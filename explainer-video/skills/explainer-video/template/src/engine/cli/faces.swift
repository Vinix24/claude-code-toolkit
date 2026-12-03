// Finds the face in a video with the Vision framework of macOS. Local: no picture leaves
// this computer.
//
//   swift faces.swift <video> <output.json> [seconds between samples]
//
// Writes {"width", "height", "duration", "samples": [{"t", "x", "y", "w", "h"}]}.
// x and y are the centre of the largest face as a fraction of the width and the height,
// with y from top to bottom. A sample without a face is left out.

import AVFoundation
import Foundation
import Vision

let args = CommandLine.arguments
guard args.count >= 3 else {
    FileHandle.standardError.write("usage: swift faces.swift <video> <output.json> [step]\n".data(using: .utf8)!)
    exit(2)
}
let input = URL(fileURLWithPath: args[1])
let output = URL(fileURLWithPath: args[2])
let step = args.count > 3 ? Double(args[3]) ?? 0.25 : 0.25

let asset = AVURLAsset(url: input)
let duration = try await asset.load(.duration).seconds
guard let track = try await asset.loadTracks(withMediaType: .video).first else {
    FileHandle.standardError.write("no video track in \(input.path)\n".data(using: .utf8)!)
    exit(1)
}
let natural = try await track.load(.naturalSize)
let transform = try await track.load(.preferredTransform)
let shown = natural.applying(transform)
let width = abs(shown.width)
let height = abs(shown.height)

let generator = AVAssetImageGenerator(asset: asset)
generator.appliesPreferredTrackTransform = true
generator.requestedTimeToleranceBefore = CMTime(seconds: 0.05, preferredTimescale: 600)
generator.requestedTimeToleranceAfter = CMTime(seconds: 0.05, preferredTimescale: 600)
generator.maximumSize = CGSize(width: 720, height: 720)

var samples: [[String: Double]] = []
var t = 0.0
while t < duration {
    let time = CMTime(seconds: t, preferredTimescale: 600)
    if let image = try? await generator.image(at: time).image {
        let request = VNDetectFaceRectanglesRequest()
        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        try? handler.perform([request])
        if let faces = request.results, let face = faces.max(by: { $0.boundingBox.width * $0.boundingBox.height < $1.boundingBox.width * $1.boundingBox.height }) {
            let box = face.boundingBox
            samples.append([
                "t": (t * 1000).rounded() / 1000,
                "x": (box.midX * 10000).rounded() / 10000,
                "y": ((1 - box.midY) * 10000).rounded() / 10000,
                "w": (box.width * 10000).rounded() / 10000,
                "h": (box.height * 10000).rounded() / 10000,
            ])
        }
    }
    t += step
}

let result: [String: Any] = ["width": Double(width), "height": Double(height), "duration": duration, "samples": samples]
let data = try JSONSerialization.data(withJSONObject: result, options: [.prettyPrinted, .sortedKeys])
try data.write(to: output)
print("\(samples.count) faces in \(Int((duration / step).rounded())) samples")
