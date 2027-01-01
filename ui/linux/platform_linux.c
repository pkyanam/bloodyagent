// platform_linux.c — the C side of ui/platform_linux.blood: everything the
// window needs on Linux that differs from macOS. X11 and Wayland are both
// supported. Only libc is linked: desktop services are reached through the
// standard freedesktop tools (gdbus/gsettings, xdg-open, wl-clipboard/xclip,
// zenity/kdialog, notify-send) with explicit fallbacks when one is absent.
//
// Every entry point is a plain function returning integers; strings are
// returned by writing UTF-8 into a caller buffer and returning the byte length
// (0 when unavailable). Nothing here logs, and nothing stores what it reads.

#define _GNU_SOURCE
#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <spawn.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

extern char **environ;

static int64_t mono_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (int64_t)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

static uint64_t copy_str(uint8_t *out, uint64_t cap, const char *s) {
    size_t n = s ? strlen(s) : 0u;
    if (out && cap > 0u) {
        size_t take = n < cap ? n : (size_t)cap;
        if (take > 0u) memcpy(out, s, take);
    }
    return (uint64_t)n;
}

// Runs argv[0] with stdout/stderr captured (stderr discarded) and optional
// stdin bytes. Returns true when the child exited within timeout_ms; *exit_code
// is its exit status or -1. Output is NUL-terminated and truncated to out_cap.
static bool run_capture(char *const argv[], const char *input, size_t input_len,
                        char *out, size_t out_cap, int timeout_ms, int *exit_code) {
    if (exit_code) *exit_code = -1;
    if (out && out_cap > 0u) out[0] = '\0';
    int outp[2] = {-1, -1};
    int inp[2] = {-1, -1};
    if (pipe2(outp, O_CLOEXEC) != 0) return false;
    if (input && pipe2(inp, O_CLOEXEC) != 0) {
        close(outp[0]); close(outp[1]);
        return false;
    }
    posix_spawn_file_actions_t fa;
    posix_spawn_file_actions_init(&fa);
    posix_spawn_file_actions_adddup2(&fa, outp[1], STDOUT_FILENO);
    if (input) {
        posix_spawn_file_actions_adddup2(&fa, inp[0], STDIN_FILENO);
    } else {
        posix_spawn_file_actions_addopen(&fa, STDIN_FILENO, "/dev/null", O_RDONLY, 0);
    }
    posix_spawn_file_actions_addopen(&fa, STDERR_FILENO, "/dev/null", O_WRONLY, 0);
    posix_spawnattr_t at;
    posix_spawnattr_init(&at);
    sigset_t nomask;
    sigemptyset(&nomask);
    posix_spawnattr_setsigmask(&at, &nomask);
    posix_spawnattr_setflags(&at, POSIX_SPAWN_SETSIGMASK);
    pid_t pid = 0;
    int rc = posix_spawnp(&pid, argv[0], &fa, &at, argv, environ);
    posix_spawn_file_actions_destroy(&fa);
    posix_spawnattr_destroy(&at);
    close(outp[1]);
    outp[1] = -1;
    if (rc != 0) {
        close(outp[0]);
        if (input) { close(inp[0]); close(inp[1]); }
        return false;
    }
    if (input) { close(inp[0]); inp[0] = -1; }

    size_t used = 0u;
    size_t written = 0u;
    bool input_open = input != NULL;
    bool out_open = true;
    bool exited = false;
    int status = 0;
    int64_t deadline = mono_ms() + (timeout_ms > 0 ? timeout_ms : 1000);
    while (true) {
        if (!exited) {
            pid_t wr = waitpid(pid, &status, WNOHANG);
            if (wr == pid) exited = true;
        }
        if (exited) {
            // Drain whatever is still buffered in the pipe.
            if (out_open) {
                struct pollfd p = { .fd = outp[0], .events = POLLIN };
                while (poll(&p, 1, 0) > 0 && (p.revents & (POLLIN | POLLHUP | POLLERR))) {
                    char buf[4096];
                    ssize_t r = read(outp[0], buf, sizeof buf);
                    if (r <= 0) { out_open = false; break; }
                    if (out && out_cap > used + 1u) {
                        size_t take = (size_t)r;
                        if (take > out_cap - 1u - used) take = out_cap - 1u - used;
                        memcpy(out + used, buf, take);
                        used += take;
                        out[used] = '\0';
                    }
                }
            }
            break;
        }
        int64_t now = mono_ms();
        if (now >= deadline) {
            kill(pid, SIGKILL);
            waitpid(pid, &status, 0);
            exited = true;
            break;
        }
        struct pollfd pfds[2];
        int nf = 0;
        int oi = -1, ii = -1;
        if (out_open) { oi = nf; pfds[nf++] = (struct pollfd){ .fd = outp[0], .events = POLLIN }; }
        if (input_open) { ii = nf; pfds[nf++] = (struct pollfd){ .fd = inp[1], .events = POLLOUT }; }
        int64_t left = deadline - now;
        int pr = nf > 0 ? poll(pfds, (nfds_t)nf, (int)(left > 20 ? 20 : left)) : 0;
        if (pr < 0 && errno == EINTR) continue;
        if (ii >= 0 && (pfds[ii].revents & (POLLOUT | POLLERR | POLLHUP))) {
            ssize_t w = write(inp[1], input + written, input_len - written);
            if (w > 0) {
                written += (size_t)w;
                if (written >= input_len) { close(inp[1]); inp[1] = -1; input_open = false; }
            } else if (w < 0 && errno != EAGAIN && errno != EINTR) {
                close(inp[1]); inp[1] = -1; input_open = false;
            } else if (w == 0) {
                close(inp[1]); inp[1] = -1; input_open = false;
            }
        }
        if (oi >= 0 && (pfds[oi].revents & (POLLIN | POLLHUP | POLLERR))) {
            char buf[4096];
            ssize_t r = read(outp[0], buf, sizeof buf);
            if (r > 0) {
                if (out && out_cap > used + 1u) {
                    size_t take = (size_t)r;
                    if (take > out_cap - 1u - used) take = out_cap - 1u - used;
                    memcpy(out + used, buf, take);
                    used += take;
                    out[used] = '\0';
                }
            } else if (r == 0) {
                out_open = false;
            } else if (errno != EAGAIN && errno != EINTR) {
                out_open = false;
            }
        }
        if (pr == 0 && nf == 0) {
            // Only waiting on the child now.
            struct timespec ts = { .tv_sec = 0, .tv_nsec = 5000000 };
            nanosleep(&ts, NULL);
        }
    }
    if (outp[0] >= 0) close(outp[0]);
    if (inp[1] >= 0) close(inp[1]);
    if (exit_code) *exit_code = (exited && WIFEXITED(status)) ? WEXITSTATUS(status) : -1;
    return exited && WIFEXITED(status);
}

// Starts a program with stdio on /dev/null in its own session and does not
// wait for it. Used for xdg-open and the portal file picker.
static bool spawn_detached(char *const argv[]) {
    posix_spawn_file_actions_t fa;
    posix_spawn_file_actions_init(&fa);
    posix_spawn_file_actions_addopen(&fa, STDIN_FILENO, "/dev/null", O_RDONLY, 0);
    posix_spawn_file_actions_addopen(&fa, STDOUT_FILENO, "/dev/null", O_WRONLY, 0);
    posix_spawn_file_actions_addopen(&fa, STDERR_FILENO, "/dev/null", O_WRONLY, 0);
    posix_spawnattr_t at;
    posix_spawnattr_init(&at);
#ifdef POSIX_SPAWN_SETSID
    posix_spawnattr_setflags(&at, POSIX_SPAWN_SETSID);
#endif
    pid_t pid = 0;
    int rc = posix_spawnp(&pid, argv[0], &fa, &at, argv, environ);
    posix_spawn_file_actions_destroy(&fa);
    posix_spawnattr_destroy(&at);
    return rc == 0;
}

static bool has_wayland(void) {
    const char *w = getenv("WAYLAND_DISPLAY");
    return w && *w;
}

// ---- Session and appearance ------------------------------------------------

// 1 = Wayland, 2 = X11, 0 = neither (no display).
uint64_t blood_plat_session(void) {
    if (has_wayland()) return 1u;
    const char *x = getenv("DISPLAY");
    if (x && *x) return 2u;
    return 0u;
}

// Reads one org.freedesktop.appearance setting from the XDG desktop portal.
// Returns false when gdbus or the portal is absent.
static bool portal_uint(const char *key, uint64_t *value) {
    char *argv[] = {
        "gdbus", "call", "--session",
        "--dest", "org.freedesktop.portal.Desktop",
        "--object-path", "/org/freedesktop/portal/desktop",
        "--method", "org.freedesktop.portal.Settings.Read",
        "org.freedesktop.appearance", (char *)key, NULL,
    };
    char buf[512];
    int code = -1;
    if (!run_capture(argv, NULL, 0u, buf, sizeof buf, 700, &code) || code != 0) return false;
    char *p = strstr(buf, "uint32 ");
    if (!p) return false;
    *value = strtoull(p + 7, NULL, 10);
    return true;
}

static bool gsettings_get(const char *schema, const char *key, char *out, size_t cap) {
    char *argv[] = {"gsettings", "get", (char *)schema, (char *)key, NULL};
    int code = -1;
    if (!run_capture(argv, NULL, 0u, out, cap, 700, &code) || code != 0) return false;
    size_t n = strlen(out);
    while (n > 0u && (out[n - 1] == '\n' || out[n - 1] == '\r' || out[n - 1] == ' ')) out[--n] = '\0';
    return true;
}

typedef struct {
    bool valid;
    int64_t at_ms;
    uint64_t dark;
    uint64_t contrast;
    uint64_t reduce_motion;
} Appearance;

static Appearance g_appearance;

static void read_appearance(void) {
    int64_t now = mono_ms();
    if (g_appearance.valid && now - g_appearance.at_ms < 2000) return;
    uint64_t dark = 0u, contrast = 0u, motion = 0u;

    uint64_t v = 0u;
    bool got_color = portal_uint("color-scheme", &v);
    if (got_color) {
        if (v == 1u) dark = 1u;
        else if (v == 2u) dark = 0u;
        else got_color = false;
    }
    uint64_t cv = 0u;
    bool got_contrast = portal_uint("contrast", &cv);
    if (got_contrast && cv >= 1u) contrast = 1u;

    const char *gtk_theme = getenv("GTK_THEME");
    if (gtk_theme) {
        if (strcasestr(gtk_theme, "dark") && !strcasestr(gtk_theme, "highcontrast-dark-inverse")) dark = 1u;
        if (strcasestr(gtk_theme, "highcontrast")) contrast = 1u;
    }
    char buf[256];
    if (!got_color) {
        if (gsettings_get("org.gnome.desktop.interface", "color-scheme", buf, sizeof buf)) {
            if (strstr(buf, "prefer-dark")) dark = 1u;
            else if (strstr(buf, "prefer-light")) dark = 0u;
            else if (gsettings_get("org.gnome.desktop.interface", "gtk-theme", buf, sizeof buf) && strcasestr(buf, "dark")) dark = 1u;
        } else if (gsettings_get("org.gnome.desktop.interface", "gtk-theme", buf, sizeof buf) && strcasestr(buf, "dark")) {
            dark = 1u;
        }
    }
    if (!got_contrast && gsettings_get("org.gnome.desktop.interface", "high-contrast", buf, sizeof buf) && strcmp(buf, "true") == 0) {
        contrast = 1u;
    }
    if (gsettings_get("org.gnome.desktop.interface", "enable-animations", buf, sizeof buf) && strcmp(buf, "false") == 0) {
        motion = 1u;
    }

    g_appearance.valid = true;
    g_appearance.at_ms = now;
    g_appearance.dark = dark;
    g_appearance.contrast = contrast;
    g_appearance.reduce_motion = motion;
}

uint64_t blood_plat_dark(void) { read_appearance(); return g_appearance.dark; }
uint64_t blood_plat_contrast(void) { read_appearance(); return g_appearance.contrast; }
uint64_t blood_plat_reduce_transparency(void) { return 0u; }
uint64_t blood_plat_reduce_motion(void) { read_appearance(); return g_appearance.reduce_motion; }

// 1 when the desktop puts window controls on the left (Ubuntu's GNOME layout,
// Unity, Pantheon); 0 for the right-hand default (upstream GNOME, KDE, Xfce,
// Hyprland, sway). Purely advisory: the compositor/WM draws the real buttons.
uint64_t blood_plat_buttons_left(void) {
    const char *d = getenv("XDG_CURRENT_DESKTOP");
    if (!d || !*d) d = getenv("DESKTOP_SESSION");
    if (!d || !*d) return 0u;
    if (strcasestr(d, "ubuntu") || strcasestr(d, "unity") || strcasestr(d, "pantheon")) return 1u;
    return 0u;
}

// Preferred UI scale in thousandths (fractional allowed, e.g. 1.5 -> 1500), or
// 0 when the user has not set BLOODYAGENT_UI_SCALE. Display scale itself comes
// from pkg/ui (Xft.dpi / GDK_SCALE / QT_SCALE_FACTOR on X11, fractional-scale-v1
// and viewporter on Wayland); this is the extra app-level multiplier.
uint64_t blood_plat_scale_milli(void) {
    const char *v = getenv("BLOODYAGENT_UI_SCALE");
    if (!v || !*v) return 0u;
    char *end = NULL;
    double s = strtod(v, &end);
    if (end == v || !(s >= 0.5 && s <= 4.0)) return 0u;
    return (uint64_t)(s * 1000.0 + 0.5);
}

// ---- XDG base directories ---------------------------------------------------

// kinds: 0 config, 1 data, 2 state, 3 cache, 4 runtime. Variables that are not
// absolute paths are ignored, as the XDG Base Directory Specification requires.
uint64_t blood_plat_xdg_dir(uint64_t kind, uint8_t *out, uint64_t cap) {
    char path[4096];
    path[0] = '\0';
    const char *home = getenv("HOME");
    const char *var = NULL;
    const char *suffix = NULL;
    switch (kind) {
        case 0u: var = "XDG_CONFIG_HOME"; suffix = ".config"; break;
        case 1u: var = "XDG_DATA_HOME"; suffix = ".local/share"; break;
        case 2u: var = "XDG_STATE_HOME"; suffix = ".local/state"; break;
        case 3u: var = "XDG_CACHE_HOME"; suffix = ".cache"; break;
        case 4u: {
            const char *r = getenv("XDG_RUNTIME_DIR");
            if (r && r[0] == '/') return copy_str(out, cap, r);
            return 0u;
        }
        default: return 0u;
    }
    const char *v = getenv(var);
    if (v && v[0] == '/') {
        snprintf(path, sizeof path, "%s", v);
    } else if (home && home[0] == '/') {
        snprintf(path, sizeof path, "%s/%s", home, suffix);
    } else {
        return 0u;
    }
    return copy_str(out, cap, path);
}

// ---- Opening links, clipboard, file choosing, notifications ----------------

uint64_t blood_plat_open_url(const uint8_t *url, uint64_t len) {
    if (!url || len == 0u || len > 2048u) return 0u;
    char u[2049];
    memcpy(u, url, (size_t)len);
    u[len] = '\0';
    if (strncasecmp(u, "https://", 8) != 0 && strncasecmp(u, "http://", 7) != 0 && strncasecmp(u, "mailto:", 7) != 0) return 0u;
    // No control characters: xdg-open is exec'd directly (never through a shell).
    for (size_t i = 0u; i < (size_t)len; i++) {
        if ((unsigned char)u[i] < 0x20u || (unsigned char)u[i] == 0x7fu) return 0u;
    }
    char *argv[] = {"xdg-open", u, NULL};
    if (spawn_detached(argv)) return 1u;
    char *gio[] = {"gio", "open", u, NULL};
    return spawn_detached(gio) ? 1u : 0u;
}

uint64_t blood_plat_clipboard_read(uint8_t *out, uint64_t cap) {
    char buf[65536];
    int code = -1;
    bool ok = false;
    if (has_wayland()) {
        char *argv[] = {"wl-paste", "--no-newline", "--type", "text/plain;charset=utf-8", NULL};
        ok = run_capture(argv, NULL, 0u, buf, sizeof buf, 1500, &code) && code == 0;
        if (!ok) {
            char *plain[] = {"wl-paste", "--no-newline", NULL};
            ok = run_capture(plain, NULL, 0u, buf, sizeof buf, 1500, &code) && code == 0;
        }
    } else {
        char *argv[] = {"xclip", "-selection", "clipboard", "-o", NULL};
        ok = run_capture(argv, NULL, 0u, buf, sizeof buf, 1500, &code) && code == 0;
    }
    if (!ok) return 0u;
    size_t n = strlen(buf);
    if (n > cap) n = (size_t)cap;
    if (out && n > 0u) memcpy(out, buf, n);
    return (uint64_t)n;
}

uint64_t blood_plat_clipboard_write(const uint8_t *text, uint64_t len) {
    if (!text && len > 0u) return 0u;
    int code = -1;
    if (has_wayland()) {
        char *argv[] = {"wl-copy", "--type", "text/plain;charset=utf-8", NULL};
        return (run_capture(argv, (const char *)text, (size_t)len, NULL, 0u, 1500, &code) && code == 0) ? 1u : 0u;
    }
    char *argv[] = {"xclip", "-selection", "clipboard", "-i", NULL};
    return (run_capture(argv, (const char *)text, (size_t)len, NULL, 0u, 1500, &code) && code == 0) ? 1u : 0u;
}

// Opens the desktop's file chooser (zenity, then kdialog) and returns the
// chosen path, or 0 when cancelled or when neither chooser is installed.
uint64_t blood_plat_pick_file(const uint8_t *title, uint64_t title_len, uint8_t *out, uint64_t cap) {
    char t[256];
    size_t tn = title_len < sizeof t - 1u ? (size_t)title_len : sizeof t - 1u;
    if (title && tn > 0u) memcpy(t, title, tn);
    t[tn] = '\0';
    char buf[4096];
    int code = -1;
    char *zenity[] = {"zenity", "--file-selection", "--title", t[0] ? t : "Choose a file", NULL};
    if (run_capture(zenity, NULL, 0u, buf, sizeof buf, 120000, &code)) {
        if (code != 0) return 0u;
        size_t n = strlen(buf);
        while (n > 0u && (buf[n - 1] == '\n' || buf[n - 1] == '\r')) buf[--n] = '\0';
        if (n == 0u) return 0u;
        return copy_str(out, cap, buf);
    }
    char *kdialog[] = {"kdialog", "--title", t[0] ? t : "Choose a file", "--getopenfilename", ".", NULL};
    if (run_capture(kdialog, NULL, 0u, buf, sizeof buf, 120000, &code)) {
        if (code != 0) return 0u;
        size_t n = strlen(buf);
        while (n > 0u && (buf[n - 1] == '\n' || buf[n - 1] == '\r')) buf[--n] = '\0';
        if (n == 0u) return 0u;
        return copy_str(out, cap, buf);
    }
    return 0u;
}

uint64_t blood_plat_notify(const uint8_t *title, uint64_t title_len, const uint8_t *body, uint64_t body_len) {
    char t[256], b[1024];
    size_t tn = title_len < sizeof t - 1u ? (size_t)title_len : sizeof t - 1u;
    size_t bn = body_len < sizeof b - 1u ? (size_t)body_len : sizeof b - 1u;
    if (title && tn > 0u) memcpy(t, title, tn);
    t[tn] = '\0';
    if (body && bn > 0u) memcpy(b, body, bn);
    b[bn] = '\0';
    char *argv[] = {"notify-send", "--app-name=bloodyagent", "--icon=bloodyagent", t, b, NULL};
    int code = -1;
    return (run_capture(argv, NULL, 0u, NULL, 0u, 1500, &code) && code == 0) ? 1u : 0u;
}
