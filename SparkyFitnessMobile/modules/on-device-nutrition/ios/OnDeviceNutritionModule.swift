import ExpoModulesCore
import ImageIO
import Foundation
#if canImport(FoundationModels)
import FoundationModels
import Vision  // OCRTool is a Vision-backed FoundationModels tool
#endif

// The Foundation Models image-attachment API ships with the iOS 27 SDK
// (Xcode 27, Swift 6.4). Older toolchains compile this module without the
// on-device path, and `isAvailable` then reports false so JS falls back to the
// server-side label scan.
#if compiler(>=6.4) && canImport(FoundationModels)
@available(iOS 27, *)
@Generable
private struct NutritionLabelExtraction {
    @Guide(description: "Product name if printed on the package, else empty")
    let name: String?
    @Guide(description: "Brand if printed on the package, else empty")
    let brand: String?
    @Guide(description: "Serving size amount, number only")
    let servingSize: Double?
    @Guide(description: "Serving size unit such as g, ml, oz, cup, piece")
    let servingUnit: String?
    @Guide(description: "Calories (kcal) PER SERVING, the number next to the word Calories, not a Daily Value")
    let calories: Double?
    @Guide(description: "Protein in grams per serving")
    let protein: Double?
    @Guide(description: "Total carbohydrate in grams per serving")
    let carbs: Double?
    @Guide(description: "Total fat in grams per serving")
    let fat: Double?
    @Guide(description: "Dietary fiber in grams per serving")
    let fiber: Double?
    @Guide(description: "Saturated fat in grams per serving")
    let saturatedFat: Double?
    @Guide(description: "Trans fat in grams per serving")
    let transFat: Double?
    @Guide(description: "Sodium in milligrams per serving")
    let sodium: Double?
    @Guide(description: "Total sugars in grams per serving")
    let sugars: Double?
    @Guide(description: "Cholesterol in milligrams per serving")
    let cholesterol: Double?
    @Guide(description: "Potassium in milligrams per serving")
    let potassium: Double?
    @Guide(description: "Calcium in milligrams per serving")
    let calcium: Double?
    @Guide(description: "Iron in milligrams per serving")
    let iron: Double?
    @Guide(description: "True when the printed values are per 100 g/ml instead of per serving")
    let valuesArePer100: Bool
}

private let extractionInstructions = """
You read nutrition facts labels. You are given the label's text, recognised \
line by line from the photo, and the photo itself. Copy numbers exactly as they \
appear in the text; use the photo only to tell which column or row a number \
belongs to. Prefer the PER SERVING column over %Daily Value and over per-100 \
columns unless only per-100 is printed. Never estimate or invent a value: leave \
a field empty when it is not printed. Do not copy a %Daily Value as a weight.
"""

@available(iOS 27, *)
@Generable
private struct SupplementIngredientExtraction {
    @Guide(description: "Ingredient name as printed, such as Vitamin C or Zinc, without the amount")
    let name: String
    @Guide(description: "Amount PER SERVING from the Amount Per Serving column, number only. Never the % Daily Value. Empty when only a percent is printed")
    let amount: Double?
    @Guide(description: "Unit printed beside the amount: mg, mcg, g, IU or kcal. Empty when none")
    let unit: String?
}

@available(iOS 27, *)
@Generable
private struct SupplementLabelExtraction {
    @Guide(description: "Product name if printed, else empty")
    let name: String?
    @Guide(description: "Brand if printed, else empty")
    let brand: String?
    @Guide(description: "One of tablet, capsule, softgel, gummy, powder, liquid when the package says so, else empty")
    let form: String?
    @Guide(description: "Serving size as printed, such as 2 Capsules")
    let serving: String?
    @Guide(description: "Every Supplement Facts line that has an amount per serving, in the order printed. Leave out lines that only show a % Daily Value, and inactive or other ingredients")
    let ingredients: [SupplementIngredientExtraction]
}

private let supplementInstructions = """
You read Supplement Facts panels. You are given the panel's text, recognised \
line by line from the photo, and the photo itself. Copy names, amounts and \
units exactly as they appear in the text; use the photo only to tell which \
column a number belongs to. Use the Amount Per Serving column, never % Daily \
Value. Never estimate or invent a value: leave a field empty when it is not \
printed.
"""

/// Text on the label, top to bottom, one recognised line per row. Run here
/// rather than left to the model's OCR tool so the numbers the model sees are
/// the printed ones, and so the caller can check the answer against them.
private func recognizeLabelText(in image: CGImage) -> String {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    // Language correction rewrites digits that look like letters, which is
    // wrong for a table of numbers.
    request.usesLanguageCorrection = false
    let handler = VNImageRequestHandler(cgImage: image)
    do {
        try handler.perform([request])
    } catch {
        return ""
    }
    let lines = (request.results ?? [])
        .sorted { $0.boundingBox.midY > $1.boundingBox.midY }
        .compactMap { $0.topCandidates(1).first?.string }
    return lines.joined(separator: "\n")
}
#endif


// Text-only features need no image attachment, so they run on iOS 26 with the
// iOS 26 SDK (Xcode 26) and do not depend on the compiler check above.
#if canImport(FoundationModels)
@available(iOS 26, *)
@Generable
private struct ParsedFoodItem {
    @Guide(description: "The food exactly as written in the sentence, without the amount or unit, such as eggs or toast")
    let name: String
    @Guide(description: "The number written before the food, as a number. Empty when no amount was written. Never guess an amount")
    let quantity: Double?
    @Guide(description: "The unit written beside the amount, such as g, cup, slice or tbsp. Empty when none was written")
    let unit: String?
}

@available(iOS 26, *)
@Generable
private struct ParsedFoodList {
    @Guide(description: "Every distinct food in the sentence, in the order written")
    let items: [ParsedFoodItem]
}

private let foodParseInstructions = """
You split a sentence about what someone ate into separate foods. Use only \
words that are in the sentence. Copy each food name as written. Only report an \
amount or unit when the sentence writes one; otherwise leave it empty. Never \
estimate, add or invent a food, an amount or a unit. Do not give nutrition \
numbers.
"""
#endif

public class OnDeviceNutritionModule: Module {
    public func definition() -> ModuleDefinition {
        Name("OnDeviceNutrition")

        Function("isAvailable") { () -> Bool in
            #if compiler(>=6.4) && canImport(FoundationModels)
            if #available(iOS 27, *) {
                if case .available = SystemLanguageModel.default.availability {
                    return true
                }
            }
            #endif
            return false
        }

        // True on iOS 26+ with Apple Intelligence enabled and the model ready.
        // Text-only features (summaries, rewording, sentence parsing) use this;
        // `isAvailable` above is the stricter iOS 27 image check.
        Function("isTextAvailable") { () -> Bool in
            #if canImport(FoundationModels)
            if #available(iOS 26, *) {
                if case .available = SystemLanguageModel.default.availability {
                    return true
                }
            }
            #endif
            return false
        }

        // Writes one short text from `prompt`. Throws when the model is not
        // available or refuses, so the caller keeps its own fixed text. Errors
        // are never logged here: they can quote the prompt, which is health data.
        AsyncFunction("writeText") {
            (prompt: String, instructions: String, maxTokens: Int, temperature: Double) -> String in
            #if canImport(FoundationModels)
            if #available(iOS 26, *) {
                guard case .available = SystemLanguageModel.default.availability else {
                    throw OnDeviceNutritionError.unavailable
                }
                // A new session per call: nothing from an earlier reply carries over.
                let session = LanguageModelSession(instructions: instructions)
                let options = GenerationOptions(
                    temperature: min(max(temperature, 0), 1),
                    maximumResponseTokens: max(16, min(maxTokens, 400))
                )
                let response = try await session.respond(to: prompt, options: options)
                return response.content
            }
            #endif
            throw OnDeviceNutritionError.unavailable
        }

        // Splits a typed sentence ("two eggs and toast with butter") into
        // items. The caller checks every item against the sentence.
        AsyncFunction("parseFoodText") { (text: String) -> [[String: Any?]] in
            #if canImport(FoundationModels)
            if #available(iOS 26, *) {
                guard case .available = SystemLanguageModel.default.availability else {
                    throw OnDeviceNutritionError.unavailable
                }
                let session = LanguageModelSession(instructions: foodParseInstructions)
                let response = try await session.respond(
                    to: "Sentence: \(text)\n\nSplit it into foods.",
                    generating: ParsedFoodList.self,
                    options: GenerationOptions(sampling: .greedy)
                )
                return response.content.items.map { item -> [String: Any?] in
                    ["name": item.name, "quantity": item.quantity, "unit": item.unit]
                }
            }
            #endif
            throw OnDeviceNutritionError.unavailable
        }

        // Returns a dictionary shaped like the server's label-scan response, or
        // throws so the caller can fall back to the server.
        AsyncFunction("scanLabel") { (base64: String) -> [String: Any?] in
            #if compiler(>=6.4) && canImport(FoundationModels)
            if #available(iOS 27, *) {
                guard let data = Data(base64Encoded: base64),
                    let source = CGImageSourceCreateWithData(data as CFData, nil),
                    let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
                else {
                    throw OnDeviceNutritionError.badImage
                }
                let ocrText = recognizeLabelText(in: image)
                let session = LanguageModelSession(instructions: extractionInstructions)
                // Greedy: the same label should give the same numbers each time.
                let response = try await session.respond(
                    generating: NutritionLabelExtraction.self,
                    options: GenerationOptions(sampling: .greedy)
                ) {
                    "Label text:\n\(ocrText)\n\nExtract the nutrition facts from this label."
                    Attachment(image)
                }
                let r = response.content
                return [
                    "name": r.name ?? "",
                    "brand": r.brand ?? "",
                    "serving_size": r.servingSize,
                    "serving_unit": r.servingUnit,
                    "calories": r.calories,
                    "protein": r.protein,
                    "carbs": r.carbs,
                    "fat": r.fat,
                    "fiber": r.fiber,
                    "saturated_fat": r.saturatedFat,
                    "trans_fat": r.transFat,
                    "sodium": r.sodium,
                    "sugars": r.sugars,
                    "cholesterol": r.cholesterol,
                    "potassium": r.potassium,
                    "calcium": r.calcium,
                    "iron": r.iron,
                    "values_are_per_100": r.valuesArePer100,
                    "ocr_text": ocrText,
                ]
            }
            #endif
            throw OnDeviceNutritionError.unavailable
        }

        // Reads a Supplement Facts panel. The caller checks the answer against
        // `ocr_text` and falls back to the server's vision provider.
        AsyncFunction("scanSupplementLabel") { (base64: String) -> [String: Any?] in
            #if compiler(>=6.4) && canImport(FoundationModels)
            if #available(iOS 27, *) {
                guard let data = Data(base64Encoded: base64),
                    let source = CGImageSourceCreateWithData(data as CFData, nil),
                    let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
                else {
                    throw OnDeviceNutritionError.badImage
                }
                let ocrText = recognizeLabelText(in: image)
                let session = LanguageModelSession(instructions: supplementInstructions)
                let response = try await session.respond(
                    generating: SupplementLabelExtraction.self,
                    options: GenerationOptions(sampling: .greedy)
                ) {
                    "Label text:\n\(ocrText)\n\nExtract the supplement facts from this label."
                    Attachment(image)
                }
                let r = response.content
                return [
                    "name": r.name ?? "",
                    "brand": r.brand ?? "",
                    "form": r.form,
                    "serving": r.serving,
                    "ingredients": r.ingredients.map { ingredient -> [String: Any?] in
                        ["name": ingredient.name, "amount": ingredient.amount, "unit": ingredient.unit]
                    },
                    "ocr_text": ocrText,
                ]
            }
            #endif
            throw OnDeviceNutritionError.unavailable
        }
    }
}

enum OnDeviceNutritionError: Error {
    case unavailable
    case badImage
}
