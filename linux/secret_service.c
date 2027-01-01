// secret_service.c — Secret Service (freedesktop.org) vault backend for Linux.
//
// libsecret is loaded with dlopen so the headless `bloody` binary keeps its
// build and runtime dependencies to libc + libdl (and OpenSSL at runtime for
// the encrypted-file vault). When no Secret Service answers on the session bus
// (or libsecret is absent) blood_ss_available() returns 0 and keychain.blood
// uses the owner-only encrypted file instead.
//
// Items are stored under the schema org.bloodyagent.Secret with attributes
// service=<cfg.service> and account=<account>, in the default collection. No
// value is ever logged; buffers holding a value are wiped before they are freed.

#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

typedef int gboolean;
typedef char gchar;
typedef void *gpointer;
typedef struct _GError {
    unsigned int domain;
    int code;
    gchar *message;
} GError;
typedef struct _SecretSchema SecretSchema;
typedef struct _SecretService SecretService;

typedef SecretSchema *(*schema_new_fn)(const gchar *name, int flags, ...);
typedef void (*schema_unref_fn)(SecretSchema *schema);
typedef gboolean (*password_store_fn)(const SecretSchema *schema, const gchar *collection, const gchar *label,
                                      const gchar *password, void *cancellable, GError **error, ...);
typedef gchar *(*password_lookup_fn)(const SecretSchema *schema, void *cancellable, GError **error, ...);
typedef gboolean (*password_clear_fn)(const SecretSchema *schema, void *cancellable, GError **error, ...);
typedef void (*password_free_fn)(gpointer password);
typedef SecretService *(*service_get_fn)(int type, void *cancellable, GError **error);
typedef void (*object_unref_fn)(gpointer object);

static struct {
    int state; // 0 = untried, 1 = ready, -1 = unavailable
    void *lib;
    schema_new_fn schema_new;
    schema_unref_fn schema_unref;
    password_store_fn store;
    password_lookup_fn lookup;
    password_clear_fn clear;
    password_free_fn password_free;
    service_get_fn service_get;
    object_unref_fn object_unref;
    SecretSchema *schema;
} g_ss;

static void *ss_sym(void *lib, const char *name) { return dlsym(lib, name); }

static bool ss_open(void) {
    if (g_ss.state != 0) return g_ss.state == 1;
    g_ss.state = -1;
    const char *names[] = {"libsecret-1.so.0", "libsecret-1.so", NULL};
    for (int i = 0; names[i]; i++) {
        g_ss.lib = dlopen(names[i], RTLD_NOW | RTLD_LOCAL);
        if (g_ss.lib) break;
    }
    if (!g_ss.lib) return false;
    g_ss.schema_new = (schema_new_fn)ss_sym(g_ss.lib, "secret_schema_new");
    g_ss.schema_unref = (schema_unref_fn)ss_sym(g_ss.lib, "secret_schema_unref");
    g_ss.store = (password_store_fn)ss_sym(g_ss.lib, "secret_password_store_sync");
    g_ss.lookup = (password_lookup_fn)ss_sym(g_ss.lib, "secret_password_lookup_sync");
    g_ss.clear = (password_clear_fn)ss_sym(g_ss.lib, "secret_password_clear_sync");
    g_ss.password_free = (password_free_fn)ss_sym(g_ss.lib, "secret_password_free");
    g_ss.service_get = (service_get_fn)ss_sym(g_ss.lib, "secret_service_get_sync");
    g_ss.object_unref = (object_unref_fn)ss_sym(g_ss.lib, "g_object_unref");
    if (!g_ss.schema_new || !g_ss.store || !g_ss.lookup || !g_ss.clear || !g_ss.password_free || !g_ss.service_get) {
        return false;
    }
    // SECRET_SCHEMA_NONE = 0, SECRET_SCHEMA_ATTRIBUTE_STRING = 0.
    g_ss.schema = g_ss.schema_new("org.bloodyagent.Secret", 0, "service", 0, "account", 0, NULL);
    if (!g_ss.schema) return false;
    g_ss.state = 1;
    return true;
}

static bool copy_attr(const uint8_t *in, uint64_t len, char *out, size_t cap) {
    if (!in || len == 0u || len >= cap) return false;
    for (uint64_t i = 0u; i < len; i++) {
        if (in[i] < 0x20u || in[i] == 0x7fu) return false;
    }
    memcpy(out, in, (size_t)len);
    out[len] = '\0';
    return true;
}

// 1 when libsecret loads and a Secret Service is reachable on the session bus.
// SECRET_SERVICE_NONE (0) only connects; it never opens a session or prompts.
uint64_t blood_ss_available(void) {
    if (!ss_open()) return 0u;
    GError *err = NULL;
    SecretService *svc = g_ss.service_get(0, NULL, &err);
    if (!svc) return 0u;
    if (g_ss.object_unref) g_ss.object_unref(svc);
    return 1u;
}

// Stores value at (service, account). Returns 1 on success.
uint64_t blood_ss_store(const uint8_t *service, uint64_t slen, const uint8_t *account, uint64_t alen,
                        const uint8_t *value, uint64_t vlen) {
    if (!ss_open()) return 0u;
    char svc[256], acct[256];
    if (!copy_attr(service, slen, svc, sizeof svc) || !copy_attr(account, alen, acct, sizeof acct)) return 0u;
    if (!value || vlen == 0u || vlen > 1048576u) return 0u;
    char *val = malloc((size_t)vlen + 1u);
    if (!val) return 0u;
    memcpy(val, value, (size_t)vlen);
    val[vlen] = '\0';
    GError *err = NULL;
    gboolean ok = g_ss.store(g_ss.schema, "default", "bloodyagent secret", val, NULL, &err,
                             "service", svc, "account", acct, NULL);
    memset(val, 0, (size_t)vlen);
    free(val);
    return ok ? 1u : 0u;
}

// Looks up (service, account). Returns the value length and copies it to out,
// or 0 when the item is missing or libsecret could not read it.
uint64_t blood_ss_lookup(const uint8_t *service, uint64_t slen, const uint8_t *account, uint64_t alen,
                         uint8_t *out, uint64_t cap) {
    if (!ss_open()) return 0u;
    char svc[256], acct[256];
    if (!copy_attr(service, slen, svc, sizeof svc) || !copy_attr(account, alen, acct, sizeof acct)) return 0u;
    GError *err = NULL;
    gchar *pw = g_ss.lookup(g_ss.schema, NULL, &err, "service", svc, "account", acct, NULL);
    if (!pw) return 0u;
    size_t n = strlen(pw);
    if (out && cap > 0u) {
        size_t take = n < (size_t)cap ? n : (size_t)cap;
        if (take > 0u) memcpy(out, pw, take);
    }
    g_ss.password_free(pw);
    return (uint64_t)n;
}

// Removes (service, account). Returns 1 when the item is gone.
uint64_t blood_ss_delete(const uint8_t *service, uint64_t slen, const uint8_t *account, uint64_t alen) {
    if (!ss_open()) return 0u;
    char svc[256], acct[256];
    if (!copy_attr(service, slen, svc, sizeof svc) || !copy_attr(account, alen, acct, sizeof acct)) return 0u;
    GError *err = NULL;
    gboolean ok = g_ss.clear(g_ss.schema, NULL, &err, "service", svc, "account", acct, NULL);
    return ok ? 1u : 0u;
}
