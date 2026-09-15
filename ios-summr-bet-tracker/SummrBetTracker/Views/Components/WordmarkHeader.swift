//
//  WordmarkHeader.swift
//  SummrBetTracker
//

import SwiftUI

/// Left-aligned brand wordmark used as the navigation title on every tab.
struct WordmarkHeader: View {
    var body: some View {
        Image("wordmark")
            .resizable()
            .aspectRatio(contentMode: .fit)
            .frame(width: 120, height: 23)
            .accessibilityLabel("Summr")
    }
}

extension View {
    /// Applies the brand wordmark as an inline leading navigation title.
    func wordmarkNavigationTitle() -> some View {
        toolbar {
            ToolbarItem(placement: .topBarLeading) {
                WordmarkHeader()
            }
        }
    }
}
