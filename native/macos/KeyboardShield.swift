import Foundation
import CoreGraphics
import ApplicationServices
import CoreAudio
import Dispatch

let outputLock = NSLock()
let cursorLock = NSLock()
var hiddenDisplays: [CGDirectDisplayID] = []

func emit(_ object: [String: Any]) {
  guard let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]) else { return }
  outputLock.lock()
  FileHandle.standardOutput.write(data)
  FileHandle.standardOutput.write(Data([10]))
  outputLock.unlock()
}

func hideCursor() {
  cursorLock.lock()
  defer { cursorLock.unlock() }
  if !hiddenDisplays.isEmpty { return }
  var count: UInt32 = 0
  guard CGGetActiveDisplayList(0, nil, &count) == .success, count > 0 else { return }
  var displays = [CGDirectDisplayID](repeating: 0, count: Int(count))
  guard CGGetActiveDisplayList(count, &displays, &count) == .success else { return }
  for id in displays.prefix(Int(count)) {
    if CGDisplayHideCursor(id) == .success { hiddenDisplays.append(id) }
  }
}

func restoreCursor() {
  cursorLock.lock()
  defer { cursorLock.unlock() }
  for id in hiddenDisplays { CGDisplayShowCursor(id) }
  hiddenDisplays.removeAll()
}

func argument(_ name: String) -> String? {
  guard let index = CommandLine.arguments.firstIndex(of: name), index + 1 < CommandLine.arguments.count else { return nil }
  return CommandLine.arguments[index + 1]
}

func permission(_ granted: Bool, _ message: String? = nil) {
  var event: [String: Any] = ["type": "permission", "granted": granted]
  if let message = message { event["message"] = message }
  emit(event)
}

func defaultOutputDevice() -> AudioDeviceID {
  var device = AudioDeviceID(kAudioObjectUnknown)
  var address = AudioObjectPropertyAddress(
    mSelector: kAudioHardwarePropertyDefaultOutputDevice,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
  )
  var size = UInt32(MemoryLayout<AudioDeviceID>.size)
  let status = AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &address, 0, nil, &size, &device)
  return status == noErr ? device : AudioDeviceID(kAudioObjectUnknown)
}

func outputDeviceName(_ device: AudioDeviceID) -> String? {
  var address = AudioObjectPropertyAddress(
    mSelector: kAudioObjectPropertyName,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
  )
  var name: Unmanaged<CFString>?
  var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
  let status = AudioObjectGetPropertyData(device, &address, 0, nil, &size, &name)
  guard status == noErr, let value = name else { return nil }
  return value.takeRetainedValue() as String
}

func outputDeviceState(_ device: AudioDeviceID) -> (available: Bool, muted: Bool, name: String?) {
  guard device != AudioDeviceID(kAudioObjectUnknown) else { return (false, false, nil) }
  var alive: UInt32 = 0
  var aliveAddress = AudioObjectPropertyAddress(
    mSelector: kAudioDevicePropertyDeviceIsAlive,
    mScope: kAudioObjectPropertyScopeGlobal,
    mElement: kAudioObjectPropertyElementMain
  )
  var aliveSize = UInt32(MemoryLayout<UInt32>.size)
  let aliveStatus = AudioObjectGetPropertyData(device, &aliveAddress, 0, nil, &aliveSize, &alive)
  if aliveStatus != noErr || alive == 0 { return (false, false, outputDeviceName(device)) }
  var address = AudioObjectPropertyAddress(
    mSelector: kAudioDevicePropertyMute,
    mScope: kAudioDevicePropertyScopeOutput,
    mElement: kAudioObjectPropertyElementMain
  )
  var muted: UInt32 = 0
  var size = UInt32(MemoryLayout<UInt32>.size)
  let status = AudioObjectGetPropertyData(device, &address, 0, nil, &size, &muted)
  return (true, status == noErr ? muted != 0 : false, outputDeviceName(device))
}

func setOutputMuted(_ device: AudioDeviceID, muted: Bool) -> Bool {
  var address = AudioObjectPropertyAddress(
    mSelector: kAudioDevicePropertyMute,
    mScope: kAudioDevicePropertyScopeOutput,
    mElement: kAudioObjectPropertyElementMain
  )
  guard AudioObjectHasProperty(device, &address) else { return false }
  var value: UInt32 = muted ? 1 : 0
  let status = AudioObjectSetPropertyData(device, &address, 0, nil, UInt32(MemoryLayout<UInt32>.size), &value)
  return status == noErr
}

func emitAudioCheck() {
  let state = outputDeviceState(defaultOutputDevice())
  var event: [String: Any] = ["type": "audio", "available": state.available, "muted": state.muted, "supported": true]
  if let name = state.name { event["deviceName"] = name }
  if !state.available { event["message"] = "未检测到可用的默认扬声器" }
  emit(event)
}

func emitAudioEnable() {
  let device = defaultOutputDevice()
  var state = outputDeviceState(device)
  if !state.available {
    emit(["type": "audio-test", "ok": false, "available": false, "muted": false, "silent": true, "message": "未检测到可用的默认扬声器"])
    return
  }
  var changed = true
  if state.muted { changed = setOutputMuted(device, muted: false) }
  state = outputDeviceState(device)
  let ok = changed && state.available && !state.muted
  var event: [String: Any] = ["type": "audio-test", "ok": ok, "available": state.available, "muted": state.muted, "silent": true]
  if let name = state.name { event["deviceName"] = name }
  if !ok { event["message"] = "无法开启扬声器，请在系统声音设置中检查输出设备。" }
  emit(event)
}

if CommandLine.arguments.contains("--audio-check") {
  emitAudioCheck()
  exit(0)
}

if CommandLine.arguments.contains("--audio-unmute") {
  emitAudioEnable()
  exit(0)
}

if CommandLine.arguments.contains("--request") {
  let options = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
  let granted = AXIsProcessTrustedWithOptions(options)
  permission(granted)
  exit(0)
}

if CommandLine.arguments.contains("--check") {
  let granted = AXIsProcessTrusted()
  permission(granted, granted ? nil : "需要开启辅助功能权限")
  exit(0)
}

let keycodeByToken: [String: Int] = [
  "ShiftLeft": 56, "ShiftRight": 60, "ControlLeft": 59, "ControlRight": 62,
  "AltLeft": 58, "AltRight": 61, "MetaLeft": 55, "MetaRight": 54,
  "KeyA": 0, "KeyS": 1, "KeyD": 2, "KeyF": 3, "KeyH": 4, "KeyG": 5,
  "KeyZ": 6, "KeyX": 7, "KeyC": 8, "KeyV": 9, "KeyB": 11, "KeyQ": 12,
  "KeyW": 13, "KeyE": 14, "KeyR": 15, "KeyY": 16, "KeyT": 17, "KeyO": 31,
  "KeyU": 32, "KeyI": 34, "KeyP": 35, "KeyL": 37, "KeyJ": 38, "KeyK": 40,
  "KeyN": 45, "KeyM": 46,
  "Digit1": 18, "Digit2": 19, "Digit3": 20, "Digit4": 21, "Digit5": 23,
  "Digit6": 22, "Digit7": 26, "Digit8": 28, "Digit9": 25, "Digit0": 29,
  "F1": 122, "F2": 120, "F3": 99, "F4": 118, "F5": 96, "F6": 97,
  "F7": 98, "F8": 100, "F9": 101, "F10": 109, "F11": 103, "F12": 111,
  "Space": 49, "Enter": 36, "Tab": 48, "Backspace": 51,
  "ArrowLeft": 123, "ArrowRight": 124, "ArrowDown": 125, "ArrowUp": 126,
  "Minus": 27, "Equal": 24, "BracketLeft": 33, "BracketRight": 30,
  "Backslash": 42, "Semicolon": 41, "Quote": 39, "Comma": 43,
  "Period": 47, "Slash": 44, "Backquote": 50
]

let requestedTokens = (argument("--keys") ?? "ShiftLeft,ShiftRight").split(separator: ",").map(String.init)
let targetTokens = requestedTokens.filter { keycodeByToken[$0] != nil }
let holdMs = max(100, Int(argument("--hold-ms") ?? "3000") ?? 3000)
if targetTokens.isEmpty {
  emit(["type": "error", "message": "未提供可用的退出快捷键"])
  exit(2)
}

func runDisplayCommand(_ path: String, _ args: [String], failure: String) {
  DispatchQueue.global(qos: .userInitiated).async {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: path)
    process.arguments = args
    process.standardOutput = FileHandle.nullDevice
    process.standardError = FileHandle.nullDevice
    do {
      try process.run()
      process.waitUntilExit()
      if process.terminationStatus != 0 { emit(["type": "display", "ok": false, "message": failure]) }
    } catch {
      emit(["type": "display", "ok": false, "message": failure])
    }
  }
}

final class Controller {
  let targets: Set<Int>
  let tokenByCode: [Int: String]
  let queue = DispatchQueue(label: "com.bytebreeze.shield.state")
  var pressed = Set<Int>()
  var startedAt: TimeInterval?
  var unlocked = false
  var tap: CFMachPort?
  var source: CFRunLoopSource?
  var lastPartial = "__initial__"

  init(tokens: [String]) {
    var codes = Set<Int>()
    var map: [Int: String] = [:]
    for token in tokens {
      if let code = keycodeByToken[token] { codes.insert(code); map[code] = token }
    }
    targets = codes
    tokenByCode = map
  }

  func handle(type: CGEventType, event: CGEvent) -> Unmanaged<CGEvent>? {
    if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
      queue.sync {
        if let tap = tap, !unlocked { CGEvent.tapEnable(tap: tap, enable: true) }
      }
      return Unmanaged.passUnretained(event)
    }
    let isUnlocked = queue.sync { unlocked }
    if isUnlocked { return Unmanaged.passUnretained(event) }
    let code = Int(event.getIntegerValueField(.keyboardEventKeycode))
    queue.sync {
      guard targets.contains(code) else { return }
      switch type {
      case .keyDown:
        pressed.insert(code)
      case .keyUp:
        pressed.remove(code)
      case .flagsChanged:
        if pressed.contains(code) { pressed.remove(code) } else { pressed.insert(code) }
      default:
        break
      }
    }
    return nil
  }

  func tick() {
    if unlocked { return }
    let now = Date().timeIntervalSinceReferenceDate
    let heldTokens = tokenByCode.filter { pressed.contains($0.key) }.map { $0.value }
    if heldTokens.isEmpty {
      startedAt = nil
      if lastPartial != "" {
        lastPartial = ""
        emit(["type": "progress", "pressed": [], "remainingMs": holdMs, "holdMs": holdMs])
      }
      return
    }
    if pressed.count == targets.count {
      if startedAt == nil { startedAt = now }
      let elapsed = (now - (startedAt ?? now)) * 1000
      let remaining = max(0.0, Double(holdMs) - elapsed)
      lastPartial = "__holding__"
      if remaining <= 0.5 {
        unlock()
      } else {
        emit(["type": "progress", "pressed": heldTokens, "remainingMs": remaining, "holdMs": holdMs])
      }
      return
    }
    startedAt = nil
    let signature = heldTokens.sorted().joined(separator: ",")
    if signature != lastPartial {
      lastPartial = signature
      emit(["type": "progress", "pressed": heldTokens, "remainingMs": holdMs, "holdMs": holdMs])
    }
  }

  func unlock() {
    if unlocked { return }
    unlocked = true
    restoreCursor()
    let activeTap = tap
    let activeSource = source
    tap = nil
    source = nil
    DispatchQueue.main.async {
      if let activeTap = activeTap { CGEvent.tapEnable(tap: activeTap, enable: false) }
      if let activeSource = activeSource { CFRunLoopRemoveSource(CFRunLoopGetMain(), activeSource, .commonModes) }
    }
    emit(["type": "unlocked"])
  }
}

guard AXIsProcessTrusted() else {
  permission(false, "需要开启辅助功能权限")
  exit(3)
}

let controller = Controller(tokens: targetTokens)
let mask = (CGEventMask(1) << CGEventType.keyDown.rawValue) |
  (CGEventMask(1) << CGEventType.keyUp.rawValue) |
  (CGEventMask(1) << CGEventType.flagsChanged.rawValue)
let callback: CGEventTapCallBack = { _, type, event, refcon in
  guard let refcon = refcon else { return Unmanaged.passUnretained(event) }
  let instance = Unmanaged<Controller>.fromOpaque(refcon).takeUnretainedValue()
  return instance.handle(type: type, event: event)
}
guard let tap = CGEvent.tapCreate(tap: .cghidEventTap, place: .headInsertEventTap, options: .defaultTap, eventsOfInterest: mask, callback: callback, userInfo: Unmanaged.passUnretained(controller).toOpaque()) else {
  permission(false, "无法创建键盘事件拦截，请确认已开启辅助功能权限")
  exit(3)
}
controller.tap = tap
let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, tap, 0)
controller.source = source
CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
CGEvent.tapEnable(tap: tap, enable: true)
hideCursor()

let timer = DispatchSource.makeTimerSource(queue: controller.queue)
timer.schedule(deadline: .now(), repeating: .milliseconds(33))
timer.setEventHandler { controller.tick() }
timer.resume()

let stdinQueue = DispatchQueue(label: "com.bytebreeze.shield.stdin")
let stdinSource = DispatchSource.makeReadSource(fileDescriptor: STDIN_FILENO, queue: stdinQueue)
stdinSource.setEventHandler {
  var buffer = [UInt8](repeating: 0, count: 4096)
  let length = read(STDIN_FILENO, &buffer, buffer.count)
  if length <= 0 { restoreCursor(); exit(0) }
  let text = String(decoding: buffer[0..<length], as: UTF8.self)
  for line in text.split(whereSeparator: \.isNewline) {
    switch String(line).trimmingCharacters(in: .whitespaces) {
    case "sleep":
      runDisplayCommand("/usr/bin/pmset", ["displaysleepnow"], failure: "无法关闭显示器")
    case "wake":
      runDisplayCommand("/usr/bin/caffeinate", ["-u", "-t", "1"], failure: "无法唤醒显示器")
    case "quit":
      restoreCursor()
      exit(0)
    default:
      break
    }
  }
}
stdinSource.resume()
signal(SIGTERM, SIG_IGN)
let terminateSource = DispatchSource.makeSignalSource(signal: SIGTERM, queue: stdinQueue)
terminateSource.setEventHandler { restoreCursor(); exit(0) }
terminateSource.resume()

emit(["type": "ready"])
CFRunLoopRun()
