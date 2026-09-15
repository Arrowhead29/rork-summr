//
//  OptionPickerSheet.swift
//  SummrBetTracker
//

import SwiftUI

/// Reusable list picker supporting single or multi selection.
struct OptionPickerSheet: View {
    let title: String
    let options: [String]
    let isMultiSelect: Bool

    @Binding var selection: [String]

    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(spacing: 0) {
                    ForEach(options, id: \.self) { option in
                        let isSelected = selection.contains(option)
                        Button {
                            Haptics.light()
                            toggle(option)
                        } label: {
                            HStack {
                                Text(option)
                                    .font(.system(size: 15, weight: isSelected ? .semibold : .regular))
                                    .foregroundStyle(isSelected ? palette.teal : palette.textPrimary)
                                Spacer()
                                if isMultiSelect && isSelected {
                                    Image(systemName: "checkmark")
                                        .font(.system(size: 15, weight: .semibold))
                                        .foregroundStyle(palette.teal)
                                }
                            }
                            .padding(.horizontal, 20)
                            .padding(.vertical, 14)
                            .background(isSelected ? palette.teal.opacity(0.08) : .clear)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)

                        Rectangle().fill(palette.border).frame(height: 0.5)
                    }
                }
                .padding(.bottom, 20)
            }
            .scrollIndicators(.hidden)
            .background(palette.background)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(palette.teal)
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationContentInteraction(.scrolls)
    }

    private func toggle(_ option: String) {
        if isMultiSelect {
            if let index = selection.firstIndex(of: option) {
                selection.remove(at: index)
            } else {
                selection.append(option)
            }
        } else {
            selection = [option]
            dismiss()
        }
    }
}
