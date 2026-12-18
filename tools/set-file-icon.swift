import AppKit

let args = CommandLine.arguments
guard args.count >= 3 else { exit(2) }
guard let image = NSImage(contentsOfFile: args[1]) else { exit(3) }
for file in args.dropFirst(2) {
  guard FileManager.default.fileExists(atPath: file) else { exit(4) }
  guard NSWorkspace.shared.setIcon(image, forFile: file, options: []) else { exit(5) }
}
