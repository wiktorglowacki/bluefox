/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* The libnix path entry points, routed through MorphOSPathIsSafe()
 * (mfbt/MorphOSCompat.c) by the --wrap list in moz.build.  The link is fully
 * static, so this covers every caller in the binary, libnix's own included
 * (fopen() -> open()).  unlink(), rmdir(), lstat() and realpath() are defined
 * in MorphOSCompat.c and call the guard, or one of these, themselves; so do
 * its setenv() and unsetenv(). */

#include <dirent.h>
#include <fcntl.h>
#include <stdarg.h>
#include <stdio.h>
#include <sys/stat.h>
#include <sys/types.h>

extern volatile int gMorphOSPathGuardOn;
int MorphOSPathIsSafe(const char* aPath, const char* aWhat);
int MorphOSEnvNameIsSafe(const char* aName, const char* aWhat);
void MorphOSPathFailed(const char* aPath, const char* aWhat);

/* GetVar() opens the name relative to ENV:, so a name with a ':' is a path. */
char* __real_getenv(const char*);
char*
__wrap_getenv(const char* name)
{
  if (__builtin_expect(!gMorphOSPathGuardOn, 1)) {
    return __real_getenv(name);
  }
  return MorphOSEnvNameIsSafe(name, "getenv") ? __real_getenv(name) : NULL;
}

int __real_open(const char*, int, ...);
int __real_creat(const char*, mode_t);
FILE* __real_fopen(const char*, const char*);
FILE* __real_freopen(const char*, const char*, FILE*);
int __real_stat(const char*, struct stat*);
int __real_access(const char*, int);
DIR* __real_opendir(const char*);
int __real_mkdir(const char*, mode_t);
int __real_rename(const char*, const char*);
int __real_remove(const char*);
int __real_chdir(const char*);
int __real_chmod(const char*, mode_t);
int __real_truncate(const char*, off_t);

/* Ask the guard, make the call, and tell the guard when it failed (it then
 * looks at IoErr() for "volume not known").  All of it is a no-op unless
 * MOZ_MORPHOS_PATH_GUARD=1. */
#define GUARDED(type, failed, what, path, call)    \
  do {                                             \
    type result;                                   \
    if (__builtin_expect(!gMorphOSPathGuardOn, 1)) { \
      return call;                                 \
    }                                              \
    if (!MorphOSPathIsSafe(path, what)) {          \
      return failed;                               \
    }                                              \
    result = call;                                 \
    if (result == failed) {                        \
      MorphOSPathFailed(path, what);               \
    }                                              \
    return result;                                 \
  } while (0)

int
__wrap_open(const char* path, int flags, ...)
{
  int mode = 0;
  if (flags & O_CREAT) {
    va_list ap;
    va_start(ap, flags);
    mode = va_arg(ap, int);
    va_end(ap);
  }
  GUARDED(int, -1, "open", path, __real_open(path, flags, mode));
}

int
__wrap_creat(const char* path, mode_t mode)
{
  GUARDED(int, -1, "creat", path, __real_creat(path, mode));
}

FILE*
__wrap_fopen(const char* path, const char* mode)
{
  GUARDED(FILE*, NULL, "fopen", path, __real_fopen(path, mode));
}

FILE*
__wrap_freopen(const char* path, const char* mode, FILE* file)
{
  GUARDED(FILE*, NULL, "freopen", path, __real_freopen(path, mode, file));
}

int
__wrap_stat(const char* path, struct stat* st)
{
  GUARDED(int, -1, "stat", path, __real_stat(path, st));
}

int
__wrap_access(const char* path, int mode)
{
  GUARDED(int, -1, "access", path, __real_access(path, mode));
}

DIR*
__wrap_opendir(const char* path)
{
  GUARDED(DIR*, NULL, "opendir", path, __real_opendir(path));
}

int
__wrap_mkdir(const char* path, mode_t mode)
{
  GUARDED(int, -1, "mkdir", path, __real_mkdir(path, mode));
}

int
__wrap_rename(const char* from, const char* to)
{
  int result;
  if (__builtin_expect(!gMorphOSPathGuardOn, 1)) {
    return __real_rename(from, to);
  }
  if (!MorphOSPathIsSafe(from, "rename") || !MorphOSPathIsSafe(to, "rename-to")) {
    return -1;
  }
  result = __real_rename(from, to);
  if (result == -1) {
    MorphOSPathFailed(from, "rename"); /* IoErr() does not say which name */
  }
  return result;
}

int
__wrap_remove(const char* path)
{
  GUARDED(int, -1, "remove", path, __real_remove(path));
}

int
__wrap_chdir(const char* path)
{
  GUARDED(int, -1, "chdir", path, __real_chdir(path));
}

int
__wrap_chmod(const char* path, mode_t mode)
{
  GUARDED(int, -1, "chmod", path, __real_chmod(path, mode));
}

int
__wrap_truncate(const char* path, off_t length)
{
  GUARDED(int, -1, "truncate", path, __real_truncate(path, length));
}
