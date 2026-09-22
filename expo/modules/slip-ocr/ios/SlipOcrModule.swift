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
  }
}
