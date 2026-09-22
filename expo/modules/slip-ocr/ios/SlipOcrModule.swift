import ExpoModulesCore
import UIKit
import Vision

/**
 * Reads the text off a bet-slip screenshot with Apple Vision, entirely on the
 * phone. Two things set it apart from a general-purpose text reader:
 *
 * - It says where each piece of text sits, so the app can put a slip back in
 *   reading order: a caption before its figure, a struck-out price before
 *   the boosted one.
 * - Vision's language correction can be switched off. It "corrects" the
 *   player and team names a slip is full of towards dictionary words
 *   (Skattebo into Skatebo), and a screenshot is sharp enough to read letter
 *   by letter without it.
 *
 * It also shrinks the screenshot down to a few thousand pixels, which is how
 * the app knows a slip's sportsbook by its colours, and cuts out the spots
 * where a pick'em arrow should be, for the app to see which way it points
 * when Vision doesn't read it.
 */
public class SlipOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SlipOcr")

    AsyncFunction("recognize") { (url: URL, languageCorrection: Bool, promise: Promise) in
      do {
        let data = try Data(contentsOf: url)
        guard let image = UIImage(data: data)?.cgImage else {
          throw Exception(name: "ImageUnreadable", description: "That file isn't an image this phone can read.")
        }

        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = languageCorrection
        try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])

        let observations = (request.results as? [VNRecognizedTextObservation]) ?? []
        let width = Double(image.width)
        let height = Double(image.height)
        var pieces: [[String: Any]] = []
        for observation in observations {
          guard let best = observation.topCandidates(1).first else {
            continue
          }
          // Vision measures in fractions of the image from its bottom-left
          // corner. The app wants pixels from the top-left, the way the screen
          // reads, so across and down compare like for like.
          let box = observation.boundingBox
          pieces.append([
            "text": best.string,
            "x": Double(box.minX) * width,
            "y": Double(1 - box.maxY) * height,
            "width": Double(box.width) * width,
            "height": Double(box.height) * height,
          ])
        }
        promise.resolve(pieces)
      } catch {
        promise.reject(error)
      }
    }

    // The image shrunk to 48 pixels across, keeping its shape: red, green and
    // blue for each pixel, row by row from the top. Drawing it small averages
    // each block of the original into one pixel.
    AsyncFunction("sample") { (url: URL, promise: Promise) in
      do {
        let data = try Data(contentsOf: url)
        guard let image = UIImage(data: data)?.cgImage, image.width > 0, image.height > 0 else {
          throw Exception(name: "ImageUnreadable", description: "That file isn't an image this phone can read.")
        }
        let width = 48
        let height = max(1, min(160, Int((Double(image.height) * Double(width) / Double(image.width)).rounded())))
        var bytes = [UInt8](repeating: 0, count: width * height * 4)
        let drawn = bytes.withUnsafeMutableBytes { buffer -> Bool in
          guard let context = CGContext(
            data: buffer.baseAddress,
            width: width,
            height: height,
            bitsPerComponent: 8,
            bytesPerRow: width * 4,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
          ) else {
            return false
          }
          context.interpolationQuality = .high
          context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
          return true
        }
        guard drawn else {
          throw Exception(name: "ImageUnreadable", description: "That image couldn't be sampled.")
        }

        var rgb: [Int] = []
        rgb.reserveCapacity(width * height * 3)
        for pixel in 0..<(width * height) {
          rgb.append(Int(bytes[pixel * 4]))
          rgb.append(Int(bytes[pixel * 4 + 1]))
          rgb.append(Int(bytes[pixel * 4 + 2]))
        }
        promise.resolve(["width": width, "height": height, "rgb": rgb])
      } catch {
        promise.reject(error)
      }
    }

    // Small greyscale crops, `size` pixels square: one for each rect in
    // `rects`, four numbers apiece (x, y, width, height, in pixels from the
    // top-left). A rect off the image comes back empty.
    AsyncFunction("crops") { (url: URL, rects: [Double], size: Int, promise: Promise) in
      do {
        let data = try Data(contentsOf: url)
        guard let image = UIImage(data: data)?.cgImage else {
          throw Exception(name: "ImageUnreadable", description: "That file isn't an image this phone can read.")
        }
        let side = max(8, min(64, size))
        let bounds = CGRect(x: 0, y: 0, width: image.width, height: image.height)
        var crops: [[Int]] = []
        var i = 0
        while i + 3 < rects.count {
          let rect = CGRect(x: rects[i], y: rects[i + 1], width: rects[i + 2], height: rects[i + 3])
            .integral
            .intersection(bounds)
          i += 4
          guard !rect.isNull, rect.width >= 1, rect.height >= 1, let piece = image.cropping(to: rect) else {
            crops.append([])
            continue
          }
          var gray = [UInt8](repeating: 0, count: side * side)
          let drawn = gray.withUnsafeMutableBytes { buffer -> Bool in
            guard let context = CGContext(
              data: buffer.baseAddress,
              width: side,
              height: side,
              bitsPerComponent: 8,
              bytesPerRow: side,
              space: CGColorSpaceCreateDeviceGray(),
              bitmapInfo: CGImageAlphaInfo.none.rawValue
            ) else {
              return false
            }
            context.interpolationQuality = .high
            context.draw(piece, in: CGRect(x: 0, y: 0, width: side, height: side))
            return true
          }
          crops.append(drawn ? gray.map { Int($0) } : [])
        }
        promise.resolve(crops)
      } catch {
        promise.reject(error)
      }
    }
  }
}
