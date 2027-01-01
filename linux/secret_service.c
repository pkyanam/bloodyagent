// secret_service.c — Secret Service (freedesktop.org) vault backend for Linux.
//
// libsecret is loaded with dlopen so the headless `bloody` binary keeps its
// build and runtime dependencies to libc + libdl (and OpenSSL at runtime for
// the encrypted-file vault). When no Secret Service answers on the session bus
// (or libsecret is absent) blood_ss_available() returns 0 and keychain.blood
// uses the owner-only encrypted file instead.
//
// Items are stored under the schema org.bloodyagent.Secret with attributes
// service=<cfg.service> and account=<account>. Storing picks an unlocked
// collection (default alias, login alias, or the first unlocked non-session
// collection) and never asks to unlock one: a locked keyring therefore fails
// fast and the caller falls back to the encrypted file instead of hanging on a
// prompt. No value is ever logged; buffers holding a value are wiped before
// they are freed.

#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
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
typedef struct _SecretCollection SecretCollection;

typedef SecretSchema *(*schema_new_fn)(const gchar *name, int flags, ...);
typedef void (*schema_unref_fn)(SecretSchema *schema);
typedef gboolean (*password_store_fn)(const SecretSchema *schema, const gchar *collection, const gchar *label,
                                      const gchar *password, void *cancellable, GError **error, ...);
typedef gchar *(*password_lookup_fn)(const SecretSchema *schema, void *cancellable, GError **error, ...);
typedef gboolean (*password_clear_fn)(const SecretSchema *schema, void *cancellable, GError **error, ...);
typedef void (*password_free_fn)(gpointer password);
typedef SecretService *(*service_get_fn)(int flags, void *cancellable, GError **error);
typedef int (*collection_get_locked_fn)(SecretCollection *collection);
typedef gboolean (*load_collections_fn)(SecretService *service, void *cancellable, GError **error);
typedef void *(*service_get_collections_fn)(SecretService *service);
typedef const gchar *(*proxy_get_path_fn)(gpointer proxy);
typedef unsigned int (*list_length_fn)(void *list);
typedef void *(*list_nth_data_fn)(void *list, unsigned int n);
typedef void (*list_free_fn)(void *list);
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
    collection_get_locked_fn collection_locked;
    load_collections_fn load_collections;
    service_get_collections_fn get_collections;
    proxy_get_path_fn proxy_path;
    list_length_fn list_length;
    list_nth_data_fn list_nth;
    list_free_fn list_free;
    object_unref_fn object_unref;
    SecretSchema *schema;
} g_ss;

static void *open_lib(const char *a, const char *b) {
    void *lib = dlopen(a, RTLD_NOW | RTLD_LOCAL);
    if (!lib && b) lib = dlopen(b, RTLD_NOW | RTLD_LOCAL);
    return lib;
}

static bool ss_open(void) {
    if (g_ss.state != 0) return g_ss.state == 1;
    g_ss.state = -1;
    g_ss.lib = open_lib("libsecret-1.so.0", "libsecret-1.so");
    if (!g_ss.lib) return false;
    void *gio = open_lib("libgio-2.0.so.0", NULL);
    void *glib = open_lib("libglib-2.0.so.0", NULL);
    void *gobject = open_lib("libgobject-2.0.so.0", NULL);
    if (!gio || !glib || !gobject) return false;
    g_ss.schema_new = (schema_new_fn)dlsym(g_ss.lib, "secret_schema_new");
    g_ss.schema_unref = (schema_unref_fn)dlsym(g_ss.lib, "secret_schema_unref");
    g_ss.store = (password_store_fn)dlsym(g_ss.lib, "secret_password_store_sync");
    g_ss.lookup = (password_lookup_fn)dlsym(g_ss.lib, "secret_password_lookup_sync");
    g_ss.clear = (password_clear_fn)dlsym(g_ss.lib, "secret_password_clear_sync");
    g_ss.password_free = (password_free_fn)dlsym(g_ss.lib, "secret_password_free");
    g_ss.service_get = (service_get_fn)dlsym(g_ss.lib, "secret_service_get_sync");
    g_ss.collection_locked = (collection_get_locked_fn)dlsym(g_ss.lib, "secret_collection_get_locked");
    g_ss.load_collections = (load_collections_fn)dlsym(g_ss.lib, "secret_service_load_collections_sync");
    g_ss.get_collections = (service_get_collections_fn)dlsym(g_ss.lib, "secret_service_get_collections");
    g_ss.proxy_path = (proxy_get_path_fn)dlsym(gio, "g_dbus_proxy_get_object_path");
    g_ss.list_length = (list_length_fn)dlsym(glib, "g_list_length");
    g_ss.list_nth = (list_nth_data_fn)dlsym(glib, "g_list_nth_data");
    g_ss.list_free = (list_free_fn)dlsym(glib, "g_list_free");
    g_ss.object_unref = (object_unref_fn)dlsym(gobject, "g_object_unref");
    if (!g_ss.schema_new || !g_ss.store || !g_ss.lookup || !g_ss.clear || !g_ss.password_free || !g_ss.service_get ||
        !g_ss.collection_locked || !g_ss.load_collections || !g_ss.get_collections || !g_ss.proxy_path ||
        !g_ss.list_length || !g_ss.list_nth || !g_ss.list_free || !g_ss.object_unref) {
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

// Picks an unlocked persistent collection and copies its D-Bus object path
// into out. Never unlocks or prompts: locked collections are skipped. A
// collection whose path mentions login/default is preferred, then any other
// unlocked collection except the daemon's transient session/private ones.
static bool usable_collection(void *cols, bool preferred_only, char *out, size_t cap) {
    unsigned int n = cols ? g_ss.list_length(cols) : 0u;
    for (unsigned int i = 0u; i < n; i++) {
        SecretCollection *col = (SecretCollection *)g_ss.list_nth(cols, i);
        if (!col || g_ss.collection_locked(col) != 0) continue;
        const char *path = g_ss.proxy_path(col);
        if (!path || path[0] != '/') continue;
        if (strstr(path, "/session") || strstr(path, "/private")) continue;
        bool preferred = strstr(path, "login") || strstr(path, "Login") || strstr(path, "default") ||
                         strstr(path, "Default");
        if (preferred_only && !preferred) continue;
        if (strlen(path) < cap) {
            snprintf(out, cap, "%s", path);
            return true;
        }
    }
    return false;
}

static bool pick_collection(SecretService *svc, char *out, size_t cap) {
    GError *err = NULL;
    (void)g_ss.load_collections(svc, NULL, &err);
    void *cols = g_ss.get_collections(svc);
    bool found = usable_collection(cols, true, out, cap) || usable_collection(cols, false, out, cap);
    if (cols) g_ss.list_free(cols);
    return found;
}

// 1 when libsecret loads and a Secret Service with at least one unlocked,
// persistent collection is reachable on the session bus. Asking for
// collections only connects and lists; it never opens a session or prompts.
uint64_t blood_ss_available(void) {
    if (!ss_open()) return 0u;
    GError *err = NULL;
    // SECRET_SERVICE_LOAD_COLLECTIONS = 2.
    SecretService *svc = g_ss.service_get(2, NULL, &err);
    if (!svc) return 0u;
    char collection[512];
    bool have = pick_collection(svc, collection, sizeof collection);
    if (getenv("BLOODYAGENT_SS_DEBUG")) {
        void *cols = g_ss.get_collections(svc);
        unsigned int n = cols ? g_ss.list_length(cols) : 0u;
        fprintf(stderr, "[ss] collections=%u have=%d picked=%s\n", n, (int)have, have ? collection : "-");
        for (unsigned int i = 0u; i < n; i++) {
            SecretCollection *c = (SecretCollection *)g_ss.list_nth(cols, i);
            fprintf(stderr, "[ss]   col %u locked=%d path=%s\n", i, c ? g_ss.collection_locked(c) : -1,
                    c ? (g_ss.proxy_path(c) ? g_ss.proxy_path(c) : "(null)") : "(null)");
        }
        if (cols) g_ss.list_free(cols);
    }
    g_ss.object_unref(svc);
    return have ? 1u : 0u;
}

// Stores value at (service, account). Returns 1 on success.
uint64_t blood_ss_store(const uint8_t *service, uint64_t slen, const uint8_t *account, uint64_t alen,
                        const uint8_t *value, uint64_t vlen) {
    if (!ss_open()) return 0u;
    char svc[256], acct[256];
    if (!copy_attr(service, slen, svc, sizeof svc) || !copy_attr(account, alen, acct, sizeof acct)) return 0u;
    if (!value || vlen == 0u || vlen > 1048576u) return 0u;
    GError *err = NULL;
    // SECRET_SERVICE_LOAD_COLLECTIONS = 2.
    SecretService *ss = g_ss.service_get(2, NULL, &err);
    if (!ss) return 0u;
    char collection[512];
    bool have = pick_collection(ss, collection, sizeof collection);
    char *val = NULL;
    bool ok = false;
    if (have) {
        val = malloc((size_t)vlen + 1u);
        if (val) {
            memcpy(val, value, (size_t)vlen);
            val[vlen] = '\0';
            ok = g_ss.store(g_ss.schema, collection, "bloodyagent secret", val, NULL, &err,
                            "service", svc, "account", acct, NULL) != 0;
            memset(val, 0, (size_t)vlen);
            free(val);
        }
    }
    g_ss.object_unref(ss);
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
