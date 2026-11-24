/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/*
 * Allocator wrappers for the tracer in mfbt/MorphOSAllocTrace.c.  This file is
 * only in links that pass -Wl,--wrap for these seven functions.  The __real_
 * references must be strong: a weak one does not pull malloc out of libnix and
 * resolves to address 0.
 */

#if defined(XP_MORPHOS) || defined(PF_ALLOCTRACE_HOST_TEST)

#include <stddef.h>

extern volatile int gMorphOSAllocTraceOn;
void MorphOSAllocTraceNote(void* ptr, size_t size);
void MorphOSAllocTraceForget(void* ptr);

extern void* __real_malloc(size_t);
extern void* __real_calloc(size_t, size_t);
extern void* __real_realloc(void*, size_t);
extern void __real_free(void*);
extern void* __real_memalign(size_t, size_t);
extern void* __real_aligned_alloc(size_t, size_t);
extern int __real_posix_memalign(void**, size_t, size_t);

void*
__wrap_malloc(size_t size)
{
  void* p = __real_malloc(size);
  if (__builtin_expect(gMorphOSAllocTraceOn, 0)) {
    MorphOSAllocTraceNote(p, size);
  }
  return p;
}

void*
__wrap_calloc(size_t count, size_t size)
{
  void* p = __real_calloc(count, size);
  if (__builtin_expect(gMorphOSAllocTraceOn, 0)) {
    MorphOSAllocTraceNote(p, count * size);
  }
  return p;
}

void*
__wrap_realloc(void* old, size_t size)
{
  /* SDK libnix realloc calls the wrapped malloc/free itself. Those hooks
   * keep old on failure and drop it for size 0; noting the result here too
   * would charge the allocation twice. */
  return __real_realloc(old, size);
}

void
__wrap_free(void* ptr)
{
  if (__builtin_expect(gMorphOSAllocTraceOn, 0)) {
    MorphOSAllocTraceForget(ptr);
  }
  __real_free(ptr);
}

void*
__wrap_memalign(size_t alignment, size_t size)
{
  void* p = __real_memalign(alignment, size);
  if (__builtin_expect(gMorphOSAllocTraceOn, 0)) {
    MorphOSAllocTraceNote(p, size);
  }
  return p;
}

void*
__wrap_aligned_alloc(size_t alignment, size_t size)
{
  void* p = __real_aligned_alloc(alignment, size);
  if (__builtin_expect(gMorphOSAllocTraceOn, 0)) {
    MorphOSAllocTraceNote(p, size);
  }
  return p;
}

int
__wrap_posix_memalign(void** out, size_t alignment, size_t size)
{
  int rc = __real_posix_memalign(out, alignment, size);
  if (!rc && __builtin_expect(gMorphOSAllocTraceOn, 0)) {
    MorphOSAllocTraceNote(*out, size);
  }
  return rc;
}

#endif
