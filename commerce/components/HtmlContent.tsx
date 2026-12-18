import { createElement, useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { Paragraph, Text, YStack } from '~/components/ui'
import { APP_FONT_FAMILY_WEB } from '~/config/fonts'
import { formatListingHtml, htmlToPlainText } from '~/lib/listing-html'
import { useAppUi } from '~/lib/theme/useAppUi'

type HtmlContentProps = {
  html: string
  emptyMessage?: string
}

/**
 * Marketplace-readable rich text — Figtree prose, relaxed leading, short paragraphs.
 * Used for PDP description, shop legal copy, and other seller HTML.
 */
export function HtmlContent({
  html,
  emptyMessage = 'No description provided for this listing.',
}: HtmlContentProps) {
  const ui = useAppUi()
  const formatted = formatListingHtml(html)

  if (!formatted) {
    return (
      <Paragraph
        color={ui.textSecondary}
        fontSize={15}
        lineHeight={24}
        fontWeight="400"
        textAlign="justify"
        width="100%"
        maxWidth="100%"
      >
        {emptyMessage}
      </Paragraph>
    )
  }

  if (Platform.OS === 'web') {
    return createElement('div', {
      className: 'listing-html-content sheconomy-prose',
      style: {
        fontFamily: APP_FONT_FAMILY_WEB,
        color: ui.text,
        width: '100%',
        maxWidth: '100%',
        textAlign: 'justify',
        textJustify: 'inter-word',
      },
      dangerouslySetInnerHTML: { __html: formatted },
    })
  }

  return <NativeHtmlContent html={formatted} />
}

function NativeHtmlContent({ html }: { html: string }) {
  const ui = useAppUi()
  const [WebViewComponent, setWebViewComponent] = useState<React.ComponentType<any> | null>(null)

  useEffect(() => {
    void import('react-native-webview').then((module) => setWebViewComponent(() => module.WebView))
  }, [])

  if (!WebViewComponent) {
    return (
      <Text
        color={ui.text}
        fontSize={15}
        lineHeight={24}
        whiteSpace="pre-wrap"
        fontWeight="400"
        textAlign="justify"
        width="100%"
        maxWidth="100%"
      >
        {htmlToPlainText(html)}
      </Text>
    )
  }

  const WebView = WebViewComponent
  const wrappedHtml = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
    html, body { margin: 0; padding: 0; background: transparent; width: 100%; }
    body {
      font-family: Figtree, -apple-system, system-ui, sans-serif;
      font-size: 15px;
      line-height: 1.65;
      letter-spacing: -0.01em;
      color: ${ui.text};
      width: 100%;
      max-width: 100%;
      text-align: justify;
      text-justify: inter-word;
      hyphens: auto;
      -webkit-font-smoothing: antialiased;
    }
    p { margin: 0 0 14px; width: 100%; text-align: justify; text-justify: inter-word; }
    p:last-child { margin-bottom: 0; }
    ul, ol { margin: 0 0 14px; padding-left: 1.2rem; width: 100%; text-align: justify; }
    li { margin: 0 0 8px; line-height: 1.6; text-align: justify; }
    img { max-width: 100%; border-radius: 10px; margin: 8px 0 14px; }
    a { color: ${ui.brand}; }
    h1,h2,h3,h4 { margin: 0 0 10px; line-height: 1.35; font-weight: 700; letter-spacing: -0.02em; text-align: left; }
    strong, b { font-weight: 700; }
  </style></head><body>${html}</body></html>`

  return (
    <YStack width="100%" minHeight={120}>
      <WebView
        originWhitelist={['*']}
        source={{ html: wrappedHtml }}
        style={{ flex: 1, minHeight: 120, backgroundColor: 'transparent' }}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        onMessage={() => undefined}
      />
    </YStack>
  )
}
