//
//  WheelDatePickerSheet.swift
//  SummrBetTracker
//

import SwiftUI

/// Month / day / year wheel picker matching the shared app's date entry.
struct WheelDatePickerSheet: View {
    @Binding var date: Date

    @Environment(\.palette) private var palette
    @Environment(\.dismiss) private var dismiss

    @State private var draft = Date()

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                DatePicker("", selection: $draft, displayedComponents: [.date])
                    .datePickerStyle(.wheel)
                    .labelsHidden()
                    .frame(maxWidth: .infinity)
                    .padding(.top, 8)

                Spacer(minLength: 0)
            }
            .background(palette.background)
            .navigationTitle("Select Date")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Cancel") { dismiss() }
                        .foregroundStyle(palette.textMuted)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") {
                        Haptics.light()
                        date = draft
                        dismiss()
                    }
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(palette.teal)
                }
            }
        }
        .presentationDetents([.height(360)])
        .onAppear { draft = date }
    }
}
