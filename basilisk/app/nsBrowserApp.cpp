/* -*- Mode: C++; tab-width: 2; indent-tabs-mode: nil; c-basic-offset: 2 -*- */
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "nsXULAppAPI.h"
#include "mozilla/AppData.h"
#include "application.ini.h"
#include "nsXPCOMGlue.h"
#if defined(XP_WIN)
#include <windows.h>
#include <stdlib.h>
#elif defined(XP_UNIX)
#include <sys/resource.h>
#include <unistd.h>
#endif

#include <stdio.h>
#include <stdarg.h>
#include <time.h>

#include "nsCOMPtr.h"
#include "nsIFile.h"
#include "nsStringGlue.h"

#ifdef XP_WIN
#define XRE_WANT_ENVIRON
#define strcasecmp _stricmp
#endif
#include "BinaryPath.h"

#include "nsXPCOMPrivate.h" // for MAXPATHLEN and XPCOM_DLL

#include "mozilla/StartupTimeline.h"
#include "mozilla/Sprintf.h"
#include "mozilla/WindowsDllBlocklist.h"

#if defined(XP_MORPHOS)
/* MorphOS takes the PPC main-task stack size from this symbol (bytes, crt0);
 * Gecko layout and JS recursion exceed the default stack size. */
extern "C" unsigned long __stack = 16 * 1024 * 1024;
#define MORPHOS_STR2(x) #x
#define MORPHOS_STR(x)  MORPHOS_STR2(x)
#ifdef APP_VERSION
extern "C" const char __attribute__((used)) __verstag[] =
  "\0$VER: BlueFox " MORPHOS_STR(APP_VERSION) " (28.11.2026)";
#else
extern "C" const char __attribute__((used)) __verstag[] =
  "\0$VER: BlueFox 57.4.2 (28.11.2026)";
#endif
extern "C" void MorphOSStopWatchdog(void);
extern "C" void MorphOSAllocTraceInit(void);
extern "C" void MorphOSSuppressDosRequesters(void);
extern "C" void MorphOSShowErrorRequester(const char* aTitle, const char* aMessage);
#endif

#if !defined(MOZ_WIDGET_COCOA)
#define MOZ_BROWSER_CAN_BE_CONTENTPROC
#include "../../ipc/contentproc/plugin-container.cpp"
#endif

#if defined(XP_MORPHOS)
#include <proto/exec.h>
#include <proto/dos.h>
#include <devices/timer.h>
#include <workbench/startup.h>
#include "../../platform/widget/morphos/MorphOSRemote.h"
#endif

using namespace mozilla;

#ifdef XP_MACOSX
#define kOSXResourcesFolder "Resources"
#endif
#define kDesktopFolder "browser"

#if defined(XP_MORPHOS)
static bool sMorphOSErrorShown = false;
#endif

static void Output(const char *fmt, ... )
{
  va_list ap;
  va_start(ap, fmt);

#if defined(XP_MORPHOS)
  char msg[1024];
  vsnprintf(msg, sizeof(msg), fmt, ap);
  fputs(msg, stderr);
  size_t len = strlen(msg);
  while (len > 0 && (msg[len - 1] == '\n' || msg[len - 1] == '\r')) {
    msg[--len] = '\0';
  }
  sMorphOSErrorShown = true;
  if (len > 0) {
    MorphOSShowErrorRequester("BlueFox", msg);
  }
#elif !defined(XP_WIN)
  vfprintf(stderr, fmt, ap);
#else
  char msg[2048];
  vsnprintf_s(msg, _countof(msg), _TRUNCATE, fmt, ap);

  wchar_t wide_msg[2048];
  MultiByteToWideChar(CP_UTF8,
                      0,
                      msg,
                      -1,
                      wide_msg,
                      _countof(wide_msg));
#if MOZ_WINCONSOLE
  fwprintf_s(stderr, wide_msg);
#else
  // Linking user32 at load-time interferes with the DLL blocklist (bug 932100).
  // This is a rare codepath, so we can load user32 at run-time instead.
  HMODULE user32 = LoadLibraryW(L"user32.dll");
  if (user32) {
    decltype(MessageBoxW)* messageBoxW =
      (decltype(MessageBoxW)*) GetProcAddress(user32, "MessageBoxW");
    if (messageBoxW) {
      messageBoxW(nullptr, wide_msg, L"Basilisk", MB_OK
                                               | MB_ICONERROR
                                               | MB_SETFOREGROUND);
    }
    FreeLibrary(user32);
  }
#endif
#endif

  va_end(ap);
}

/**
 * Return true if |arg| matches the given argument name.
 */
static bool IsArg(const char* arg, const char* s)
{
  if (*arg == '-')
  {
    if (*++arg == '-')
      ++arg;
    return !strcasecmp(arg, s);
  }

#if defined(XP_WIN)
  if (*arg == '/')
    return !strcasecmp(++arg, s);
#endif

  return false;
}

#ifdef XPCOM_GLUE
XRE_GetFileFromPathType XRE_GetFileFromPath;
XRE_CreateAppDataType XRE_CreateAppData;
XRE_FreeAppDataType XRE_FreeAppData;
XRE_StartupTimelineRecordType XRE_StartupTimelineRecord;
XRE_mainType XRE_main;
XRE_StopLateWriteChecksType XRE_StopLateWriteChecks;
XRE_XPCShellMainType XRE_XPCShellMain;
XRE_GetProcessTypeType XRE_GetProcessType;
XRE_SetProcessTypeType XRE_SetProcessType;
XRE_InitChildProcessType XRE_InitChildProcess;
XRE_EnableSameExecutableForContentProcType XRE_EnableSameExecutableForContentProc;
#ifdef LIBFUZZER
XRE_LibFuzzerSetMainType XRE_LibFuzzerSetMain;
XRE_LibFuzzerGetFuncsType XRE_LibFuzzerGetFuncs;
#endif

static const nsDynamicFunctionLoad kXULFuncs[] = {
    { "XRE_GetFileFromPath", (NSFuncPtr*) &XRE_GetFileFromPath },
    { "XRE_CreateAppData", (NSFuncPtr*) &XRE_CreateAppData },
    { "XRE_FreeAppData", (NSFuncPtr*) &XRE_FreeAppData },
    { "XRE_StartupTimelineRecord", (NSFuncPtr*) &XRE_StartupTimelineRecord },
    { "XRE_main", (NSFuncPtr*) &XRE_main },
    { "XRE_StopLateWriteChecks", (NSFuncPtr*) &XRE_StopLateWriteChecks },
    { "XRE_XPCShellMain", (NSFuncPtr*) &XRE_XPCShellMain },
    { "XRE_GetProcessType", (NSFuncPtr*) &XRE_GetProcessType },
    { "XRE_SetProcessType", (NSFuncPtr*) &XRE_SetProcessType },
    { "XRE_InitChildProcess", (NSFuncPtr*) &XRE_InitChildProcess },
    { "XRE_EnableSameExecutableForContentProc", (NSFuncPtr*) &XRE_EnableSameExecutableForContentProc },
#ifdef LIBFUZZER
    { "XRE_LibFuzzerSetMain", (NSFuncPtr*) &XRE_LibFuzzerSetMain },
    { "XRE_LibFuzzerGetFuncs", (NSFuncPtr*) &XRE_LibFuzzerGetFuncs },
#endif
    { nullptr, nullptr }
};
#endif /* XPCOM_GLUE -- statically linked builds call the functions directly,
        * declared by nsXULAppAPI.h. */

#ifdef LIBFUZZER
int libfuzzer_main(int argc, char **argv);

/* This wrapper is used by the libFuzzer main to call into libxul */

void libFuzzerGetFuncs(const char* moduleName, LibFuzzerInitFunc* initFunc,
                       LibFuzzerTestingFunc* testingFunc) {
  return XRE_LibFuzzerGetFuncs(moduleName, initFunc, testingFunc);
}
#endif

static int do_main(int argc, char* argv[], char* envp[], nsIFile *xreDirectory)
{
  nsCOMPtr<nsIFile> appini;
  nsresult rv;
  uint32_t mainFlags = 0;

  // Allow basilisk.exe to launch XULRunner apps via -app <application.ini>
  // Note that -app must be the *first* argument.
  const char *appDataFile = getenv("XUL_APP_FILE");
  if (appDataFile && *appDataFile) {
    rv = XRE_GetFileFromPath(appDataFile, getter_AddRefs(appini));
    if (NS_FAILED(rv)) {
      Output("Invalid path found: '%s'", appDataFile);
      return 255;
    }
  }
  else if (argc > 1 && IsArg(argv[1], "app")) {
    if (argc == 2) {
      Output("Incorrect number of arguments passed to -app");
      return 255;
    }

    rv = XRE_GetFileFromPath(argv[2], getter_AddRefs(appini));
    if (NS_FAILED(rv)) {
      Output("application.ini path not recognized: '%s'", argv[2]);
      return 255;
    }

    char appEnv[MAXPATHLEN];
    SprintfLiteral(appEnv, "XUL_APP_FILE=%s", argv[2]);
    if (putenv(strdup(appEnv))) {
      Output("Couldn't set %s.\n", appEnv);
      return 255;
    }
    argv[2] = argv[0];
    argv += 2;
    argc -= 2;
  } else if (argc > 1 && IsArg(argv[1], "xpcshell")) {
    for (int i = 1; i < argc; i++) {
      argv[i] = argv[i + 1];
    }

    return XRE_XPCShellMain(--argc, argv, envp);
  }

  if (appini) {
    nsXREAppData *appData;
    rv = XRE_CreateAppData(appini, &appData);
    if (NS_FAILED(rv)) {
      Output("Couldn't read application.ini");
      return 255;
    }
#if defined(HAS_DLL_BLOCKLIST)
    // The dll blocklist operates in the exe vs. xullib. Pass a flag to
    // xullib so automated tests can check the result once the browser
    // is up and running.
    appData->flags |=
      DllBlocklist_CheckStatus() ? NS_XRE_DLL_BLOCKLIST_ENABLED : 0;
#endif
    // xreDirectory already has a refcount from NS_NewLocalFile
    appData->xreDirectory = xreDirectory;
    int result = XRE_main(argc, argv, appData, mainFlags);
#if defined(XP_MORPHOS)
    MorphOSTrace("xre-main=%d", result);
#endif
    XRE_FreeAppData(appData);
    return result;
  }

  ScopedAppData appData(&sAppData);
  nsCOMPtr<nsIFile> exeFile;
  rv = mozilla::BinaryPath::GetFile(argv[0], getter_AddRefs(exeFile));
#if defined(XP_MORPHOS)
  MorphOSTrace("do-main: getfile rv=%d", (int)rv);
#endif
  if (NS_FAILED(rv)) {
    Output("Couldn't find the application directory.\n");
    return 255;
  }

  nsCOMPtr<nsIFile> greDir;
  exeFile->GetParent(getter_AddRefs(greDir));
#ifdef XP_MACOSX
  greDir->SetNativeLeafName(NS_LITERAL_CSTRING(kOSXResourcesFolder));
#endif
  nsCOMPtr<nsIFile> appSubdir;
  greDir->Clone(getter_AddRefs(appSubdir));
  appSubdir->Append(NS_LITERAL_STRING(kDesktopFolder));

  SetStrongPtr(appData.directory, static_cast<nsIFile*>(appSubdir.get()));
  // xreDirectory already has a refcount from NS_NewLocalFile
  appData.xreDirectory = xreDirectory;

#if defined(HAS_DLL_BLOCKLIST)
  appData.flags |=
    DllBlocklist_CheckStatus() ? NS_XRE_DLL_BLOCKLIST_ENABLED : 0;
#endif

#ifdef LIBFUZZER
  if (getenv("LIBFUZZER"))
    XRE_LibFuzzerSetMain(argc, argv, libfuzzer_main);
#endif

#if defined(XP_MORPHOS)
  {
    int result = XRE_main(argc, argv, &appData, mainFlags);
    MorphOSTrace("xre-main=%d", result);
    return result;
  }
#else
  return XRE_main(argc, argv, &appData, mainFlags);
#endif
}

static bool
FileExists(const char *path)
{
#ifdef XP_WIN
  wchar_t wideDir[MAX_PATH];
  MultiByteToWideChar(CP_UTF8, 0, path, -1, wideDir, MAX_PATH);
  DWORD fileAttrs = GetFileAttributesW(wideDir);
  return fileAttrs != INVALID_FILE_ATTRIBUTES;
#else
  return access(path, R_OK) == 0;
#endif
}

static nsresult
InitXPCOMGlue(const char *argv0, nsIFile **xreDirectory)
{
  char exePath[MAXPATHLEN];

  nsresult rv = mozilla::BinaryPath::Get(argv0, exePath);
#if defined(XP_MORPHOS)
  MorphOSTrace("binpath rv=%d path=%s", (int)rv,
               NS_SUCCEEDED(rv) ? exePath : "(failed)");
#endif
  if (NS_FAILED(rv)) {
    Output("Couldn't find the application directory.\n");
    return rv;
  }

  char *lastSlash = strrchr(exePath, XPCOM_FILE_PATH_SEPARATOR[0]);
#if defined(XP_MORPHOS)
  // At a native volume root the separator is ':' (e.g. Work:powerfox).
  bool nativeVolumeRoot = false;
  if (!lastSlash) {
    lastSlash = strrchr(exePath, ':');
    nativeVolumeRoot = lastSlash != nullptr;
  }
#endif
  if (!lastSlash)
    return NS_ERROR_FAILURE;

#ifdef XPCOM_GLUE
  if ((size_t(lastSlash - exePath) > MAXPATHLEN - sizeof(XPCOM_DLL) - 1))
    return NS_ERROR_FAILURE;

  strcpy(lastSlash + 1, XPCOM_DLL);

  if (!FileExists(exePath)) {
    Output("Could not find the Mozilla runtime.\n");
    return NS_ERROR_FAILURE;
  }

  // We do this because of data in bug 771745
  XPCOMGlueEnablePreload();

  rv = XPCOMGlueStartup(exePath);
  if (NS_FAILED(rv)) {
    Output("Couldn't load XPCOM.\n");
    return rv;
  }

  rv = XPCOMGlueLoadXULFunctions(kXULFuncs);
  if (NS_FAILED(rv)) {
    Output("Couldn't load XRE functions.\n");
    return rv;
  }
#else
  /* Static build (MorphOS): XPCOM, libxul and NSS are linked into the
   * program.  There is no XPCOM_DLL to load and the XRE_* entry points are
   * ordinary functions declared by nsXULAppAPI.h; only the executable's
   * directory is needed below. */
#endif

  // This will set this thread as the main thread.
  NS_LogInit();
#if defined(XP_MORPHOS)
  MorphOSTrace("ns-log-init done");
#endif

  if (xreDirectory) {
    // chop XPCOM_DLL off exePath
#if defined(XP_MORPHOS)
    if (nativeVolumeRoot) {
      lastSlash[1] = '\0';
    } else
#endif
    *lastSlash = '\0';
#ifdef XP_MACOSX
    lastSlash = strrchr(exePath, XPCOM_FILE_PATH_SEPARATOR[0]);
    strcpy(lastSlash + 1, kOSXResourcesFolder);
#endif
#ifdef XP_WIN
    rv = NS_NewLocalFile(NS_ConvertUTF8toUTF16(exePath), false,
                         xreDirectory);
#else
    rv = NS_NewNativeLocalFile(nsDependentCString(exePath), false,
                               xreDirectory);
#endif
  }

#if defined(XP_MORPHOS)
  MorphOSTrace("initxpcomglue rv=%d", (int)rv);
#endif
  return rv;
}

#if defined(XP_MORPHOS)
static bool
MorphOSAmigaPathToFileURI(const char* aPath, char* aOut, size_t aOutSize)
{
  if (!aPath || !*aPath || aOutSize < 10) {
    return false;
  }

  static const char kHex[] = "0123456789ABCDEF";
  const char* prefix = (aPath[0] == '/') ? "file://" : "file:///";
  size_t pos = strlen(prefix);
  if (pos >= aOutSize) {
    return false;
  }
  memcpy(aOut, prefix, pos);

  for (const unsigned char* p = reinterpret_cast<const unsigned char*>(aPath);
       *p != '\0'; ++p) {
    unsigned char ch = *p;
    bool safe =
      (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') ||
      (ch >= '0' && ch <= '9') || ch == '-' || ch == '_' || ch == '.' ||
      ch == '~' || ch == '/' || ch == ':' || ch == '!' || ch == '$' ||
      ch == '&' || ch == '\'' || ch == '(' || ch == ')' || ch == '*' ||
      ch == '+' || ch == ',' || ch == '=' || ch == '@';
    if (safe) {
      if (pos + 1 >= aOutSize) {
        return false;
      }
      aOut[pos++] = static_cast<char>(ch);
    } else {
      if (pos + 3 >= aOutSize) {
        return false;
      }
      aOut[pos++] = '%';
      aOut[pos++] = kHex[(ch >> 4) & 0xF];
      aOut[pos++] = kHex[ch & 0xF];
    }
  }
  aOut[pos] = '\0';
  return true;
}

static bool
MorphOSHasURIScheme(const char* aArg)
{
  if (!aArg || !*aArg) {
    return false;
  }
  if (strstr(aArg, "://") != nullptr) {
    return true;
  }
  return strncasecmp(aArg, "about:", 6) == 0 ||
         strncasecmp(aArg, "data:", 5) == 0 ||
         strncasecmp(aArg, "chrome:", 7) == 0 ||
         strncasecmp(aArg, "javascript:", 11) == 0 ||
         strncasecmp(aArg, "mailto:", 7) == 0 ||
         strncasecmp(aArg, "view-source:", 12) == 0;
}

static void
MorphOSNormalizeURLArg(const char* aArg, char* aOut, size_t aOutSize)
{
  if (!aOut || aOutSize == 0) {
    return;
  }
  aOut[0] = '\0';
  if (!aArg || !*aArg) {
    return;
  }
  if (!MorphOSHasURIScheme(aArg)) {
    char resolved[1024];
    if (MorphOSResolveExistingPath(aArg, resolved, sizeof(resolved)) &&
        MorphOSAmigaPathToFileURI(resolved, aOut, aOutSize)) {
      return;
    }
  }
  snprintf(aOut, aOutSize, "%s", aArg);
}

static bool
MorphOSResolveWBArg(const struct WBArg& aArg, char* aOut, size_t aOutSize)
{
  if (!aOut || aOutSize == 0) {
    return false;
  }
  aOut[0] = '\0';
  // Workbench owns wa_Lock; never UnLock() it.
  if (aArg.wa_Lock) {
    if (!NameFromLock(aArg.wa_Lock, reinterpret_cast<STRPTR>(aOut), aOutSize)) {
      aOut[0] = '\0';
      return false;
    }
    if (aArg.wa_Name && aArg.wa_Name[0] != '\0') {
      if (!AddPart(reinterpret_cast<STRPTR>(aOut),
                   reinterpret_cast<CONST_STRPTR>(aArg.wa_Name), aOutSize)) {
        aOut[0] = '\0';
        return false;
      }
    }
    return aOut[0] != '\0';
  }
  if (aArg.wa_Name && aArg.wa_Name[0] != '\0') {
    snprintf(aOut, aOutSize, "%s", reinterpret_cast<const char*>(aArg.wa_Name));
    return true;
  }
  return false;
}

struct MorphOSWorkbenchArgv
{
  int argc;
  char** argv;

  MorphOSWorkbenchArgv() : argc(0), argv(nullptr) {}
  ~MorphOSWorkbenchArgv()
  {
    if (argv) {
      for (int i = 0; i < argc; ++i) {
        free(argv[i]);
      }
      free(argv);
    }
  }

  bool Build(struct WBStartup* aWbs)
  {
    LONG numArgs = (aWbs && aWbs->sm_NumArgs > 0 && aWbs->sm_ArgList)
                   ? aWbs->sm_NumArgs : 0;
    size_t slots = static_cast<size_t>(numArgs > 0 ? numArgs : 1) + 1;
    argv = static_cast<char**>(calloc(slots, sizeof(char*)));
    if (!argv) {
      return false;
    }

    char pathBuf[1024];
    if (numArgs > 0 &&
        MorphOSResolveWBArg(aWbs->sm_ArgList[0], pathBuf, sizeof(pathBuf))) {
      argv[0] = strdup(pathBuf);
    }
    if (!argv[0]) {
      argv[0] = strdup("PROGDIR:bluefox");
    }
    if (!argv[0]) {
      return false;
    }
    argc = 1;

    for (LONG i = 1; i < numArgs; ++i) {
      if (!MorphOSResolveWBArg(aWbs->sm_ArgList[i], pathBuf, sizeof(pathBuf))) {
        continue;
      }
      char uriBuf[2048];
      const char* argStr = MorphOSAmigaPathToFileURI(pathBuf, uriBuf,
                                                     sizeof(uriBuf))
                           ? uriBuf : pathBuf;
      char* copy = strdup(argStr);
      if (copy) {
        argv[argc++] = copy;
      }
    }
    argv[argc] = nullptr;
    return true;
  }
};

static bool
MorphOSProbeFreopen(const char* aPath, FILE* aStream)
{
  // Probe with fopen first: a failed freopen closes the existing stream.
  FILE* probe = fopen(aPath, "w");
  if (!probe) {
    return false;
  }
  fclose(probe);
  return freopen(aPath, "w", aStream) != nullptr;
}

static bool
MorphOSTryForwardToRunningInstance(int aArgc, char* aArgv[])
{
  for (int i = 1; i < aArgc; ++i) {
    const char* a = aArgv[i];
    if (!a) {
      continue;
    }
    if (IsArg(a, "no-remote") || IsArg(a, "new-instance") ||
        IsArg(a, "safe-mode") || IsArg(a, "P") || IsArg(a, "profile") ||
        IsArg(a, "ProfileManager") || IsArg(a, "CreateProfile") ||
        IsArg(a, "version") || IsArg(a, "v") || IsArg(a, "h") ||
        IsArg(a, "help") || IsArg(a, "contentproc") || IsArg(a, "xpcshell") ||
        IsArg(a, "app")) {
      return false;
    }
  }

  // Allocate reply port and timeout timer outside Forbid(); AllocSignal /
  // OpenDevice can break it.
  struct MsgPort* replyPort = CreateMsgPort();
  if (!replyPort) {
    return false;
  }

  struct MsgPort* timerPort = CreateMsgPort();
  struct timerequest* timerReq = timerPort
    ? static_cast<struct timerequest*>(
        CreateIORequest(timerPort, sizeof(struct timerequest)))
    : nullptr;
  if (!timerReq ||
      OpenDevice(reinterpret_cast<CONST_STRPTR>(TIMERNAME), UNIT_MICROHZ,
                 &timerReq->tr_node, 0) != 0) {
    if (timerReq) {
      DeleteIORequest(timerReq);
    }
    if (timerPort) {
      DeleteMsgPort(timerPort);
    }
    DeleteMsgPort(replyPort);
    return false;
  }

  const ULONG replySig = 1UL << replyPort->mp_SigBit;
  const ULONG timerSig = 1UL << timerPort->mp_SigBit;

  uint32_t baseFlags = 0;
  const char* urls[32];
  int urlCount = 0;

  for (int i = 1; i < aArgc; ++i) {
    const char* a = aArgv[i];
    if (!a || !*a) {
      continue;
    }
    if (IsArg(a, "new-window")) {
      baseFlags |= MORPHOS_REMOTE_FLAG_NEWWINDOW;
      if (i + 1 < aArgc && aArgv[i + 1] && aArgv[i + 1][0] != '-' &&
          urlCount < 32) {
        urls[urlCount++] = aArgv[++i];
      }
    } else if (IsArg(a, "new-tab")) {
      baseFlags |= MORPHOS_REMOTE_FLAG_NEWTAB;
      if (i + 1 < aArgc && aArgv[i + 1] && aArgv[i + 1][0] != '-' &&
          urlCount < 32) {
        urls[urlCount++] = aArgv[++i];
      }
    } else if (IsArg(a, "url")) {
      if (i + 1 < aArgc && aArgv[i + 1] && urlCount < 32) {
        urls[urlCount++] = aArgv[++i];
      }
    } else if (a[0] != '-') {
      if (urlCount < 32) {
        urls[urlCount++] = a;
      }
    }
  }

  auto sendOne = [&](uint32_t aFlags, const char* aURL) -> bool {
    struct MorphOSRemoteMsg rmsg;
    memset(&rmsg, 0, sizeof(rmsg));
    rmsg.msg.mn_Node.ln_Type = NT_MESSAGE;
    rmsg.msg.mn_ReplyPort = replyPort;
    rmsg.msg.mn_Length = sizeof(rmsg);
    rmsg.magic = MORPHOS_REMOTE_MAGIC;
    rmsg.flags = aFlags;
    if (aURL && *aURL) {
      MorphOSNormalizeURLArg(aURL, rmsg.url, sizeof(rmsg.url));
    }

    SetSignal(0, replySig | timerSig);

    Forbid();
    struct MsgPort* remotePort =
      FindPort(reinterpret_cast<CONST_STRPTR>(MORPHOS_REMOTE_PORT_NAME));
    if (!remotePort) {
      Permit();
      return false;
    }
    PutMsg(remotePort, &rmsg.msg);
    Permit();

    // Guard against an orphaned BLUEFOX.REMOTE port left behind by a crashed
    // instance; WaitPort() would otherwise block forever.
    timerReq->tr_node.io_Command = TR_ADDREQUEST;
    timerReq->tr_time.tv_secs = 3;
    timerReq->tr_time.tv_micro = 0;
    SendIO(&timerReq->tr_node);

    Wait(replySig | timerSig);

    bool gotReply = false;
    bool dequeued = false;
    Forbid();
    if (GetMsg(replyPort)) {
      gotReply = true;
    } else {
      struct MsgPort* currentPort =
        FindPort(reinterpret_cast<CONST_STRPTR>(MORPHOS_REMOTE_PORT_NAME));
      if (currentPort) {
        for (struct Node* n = currentPort->mp_MsgList.lh_Head;
             n && n->ln_Succ;
             n = n->ln_Succ) {
          if (n == &rmsg.msg.mn_Node) {
            Remove(n);
            dequeued = true;
            break;
          }
        }
      }
    }
    Permit();

    if (!CheckIO(&timerReq->tr_node)) {
      AbortIO(&timerReq->tr_node);
    }
    WaitIO(&timerReq->tr_node);

    if (gotReply) {
      return rmsg.accepted != 0;
    }
    if (dequeued) {
      return false;
    }

    // Message was already dequeued by the peer; wait for its reply so rmsg
    // stays valid on the stack until ReplyMsg() completes.
    WaitPort(replyPort);
    GetMsg(replyPort);
    return rmsg.accepted != 0;
  };

  bool forwarded = false;
  if (urlCount == 0) {
    forwarded = sendOne(baseFlags | MORPHOS_REMOTE_FLAG_SHOW, nullptr);
  } else {
    uint32_t openFlags = (baseFlags & MORPHOS_REMOTE_FLAG_NEWWINDOW)
                         ? baseFlags
                         : (baseFlags | MORPHOS_REMOTE_FLAG_NEWTAB);
    for (int i = 0; i < urlCount; ++i) {
      if (!sendOne(openFlags, urls[i])) {
        break;
      }
      forwarded = true;
    }
  }

  CloseDevice(&timerReq->tr_node);
  DeleteIORequest(timerReq);
  DeleteMsgPort(timerPort);
  DeleteMsgPort(replyPort);
  return forwarded;
}
#endif

int main(int argc, char* argv[], char* envp[])
{
#if defined(XP_MORPHOS)
  const bool launchedFromWorkbench = (argc == 0);
  /* Suppress DOS error requesters ("Please insert volume ...") when
   * MOZ_MORPHOS_DOS_REQUESTERS=0 is set, and initialize the optional path
   * guard (MOZ_MORPHOS_PATH_GUARD=1). */
  MorphOSSuppressDosRequesters();
  MorphOSAllocTraceInit();   /* PF_ALLOCTRACE=<file>, else nothing */

  /* Gate pf.out/pf.err behind explicit logging env vars so the app drawer
   * stays clean.  Shell launches keep their console streams; Workbench
   * launches without logging (or when the log path is read-only) redirect to
   * NIL:. */
  {
    const char* logDir = getenv("MOZ_MORPHOS_LOG_DIR");
    const char* stdioLog = getenv("MOZ_MORPHOS_STDIO_LOG");
    bool wantStdioLog =
      (logDir && logDir[0] != '\0' && logDir[0] != '\n' && logDir[0] != '\r') ||
      MorphOSEnvValueIsOne(stdioLog);
    if (wantStdioLog) {
      char logPath[512];
      MorphOSLogPath("pf.out", logPath, sizeof(logPath));
      if (!MorphOSProbeFreopen(logPath, stdout) && launchedFromWorkbench) {
        MorphOSProbeFreopen("NIL:", stdout);
      }
      MorphOSLogPath("pf.err", logPath, sizeof(logPath));
      if (!MorphOSProbeFreopen(logPath, stderr) && launchedFromWorkbench) {
        MorphOSProbeFreopen("NIL:", stderr);
      }
    } else if (launchedFromWorkbench) {
      MorphOSProbeFreopen("NIL:", stdout);
      MorphOSProbeFreopen("NIL:", stderr);
    }
  }

  MorphOSWorkbenchArgv wbArgv;
  static char* sEmptyEnvp[] = { nullptr };
  if (launchedFromWorkbench) {
    struct WBStartup* wbs = reinterpret_cast<struct WBStartup*>(argv);
    if (!wbArgv.Build(wbs)) {
      Output("Failed to initialize Workbench startup arguments.\n");
      return 255;
    }
    argc = wbArgv.argc;
    argv = wbArgv.argv;
    envp = sEmptyEnvp;
  }

  if (MorphOSTryForwardToRunningInstance(argc, argv)) {
    return 0;
  }

  MorphOSTrace("main");
  // Bring-up helpers intercept native traps and restart the faulting task.
  // Leave normal exception handling intact unless explicitly requested.
  const char* diagnostics = getenv("MOZ_MORPHOS_DIAGNOSTICS");
  if (MorphOSEnvValueIsOne(diagnostics)) {
    MorphOSStartWatchdog();
  }
  struct StopDiagnosticsOnReturn {
    ~StopDiagnosticsOnReturn() { MorphOSStopWatchdog(); }
  } stopDiagnosticsOnReturn;
#endif
  mozilla::TimeStamp start = mozilla::TimeStamp::Now();

#ifdef HAS_DLL_BLOCKLIST
  DllBlocklist_Initialize();

#ifdef DEBUG
  // In order to be effective against AppInit DLLs, the blocklist must be
  // initialized before user32.dll is loaded into the process (bug 932100).
  if (GetModuleHandleA("user32.dll")) {
    fprintf(stderr, "DLL blocklist was unable to intercept AppInit DLLs.\n");
  }
#endif
#endif

#ifdef MOZ_BROWSER_CAN_BE_CONTENTPROC
  // We are launching as a content process, delegate to the appropriate
  // main
  if (argc > 1 && IsArg(argv[1], "contentproc")) {
    nsresult rv = InitXPCOMGlue(argv[0], nullptr);
    if (NS_FAILED(rv)) {
      return 255;
    }

    int result = content_process_main(argc, argv);

    // InitXPCOMGlue calls NS_LogInit, so we need to balance it here.
    NS_LogTerm();

    return result;
  }
#endif


  nsIFile *xreDirectory;

  nsresult rv = InitXPCOMGlue(argv[0], &xreDirectory);
#if defined(XP_MORPHOS)
  MorphOSTrace("main: initglue rv=%d", (int)rv);
#endif
  if (NS_FAILED(rv)) {
#if defined(XP_MORPHOS)
    if (!sMorphOSErrorShown) {
      Output("Failed to initialize BlueFox runtime (0x%08x).\n",
             static_cast<unsigned>(rv));
    }
#endif
    return 255;
  }

#ifdef MOZ_BROWSER_CAN_BE_CONTENTPROC
  XRE_EnableSameExecutableForContentProc();
#endif

  int result = do_main(argc, argv, envp, xreDirectory);

  NS_LogTerm();

#ifdef XP_MACOSX
  // Allow writes again. While we would like to catch writes from static
  // destructors to allow early exits to use _exit, we know that there is
  // at least one such write that we don't control (see bug 826029). For
  // now we enable writes again and early exits will have to use exit instead
  // of _exit.
  XRE_StopLateWriteChecks();
#endif

  return result;
}
