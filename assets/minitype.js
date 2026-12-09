// @ts-nocheck -- runs in the browser, in the AMD loader of HonKit's theme, not in Node
require(['gitbook'], gitbook => {
  // The plugin puts the file name in pluginsConfig when the book has a PDF
  // (see config in src/index.js), so a language that has none gets no button.
  gitbook.events.bind('start', (_event, pluginsConfig) => {
    const { pdf } = pluginsConfig.minitype || {}
    if (!pdf) {
      return
    }
    gitbook.toolbar.createButton({
      icon: 'fa fa-file-pdf-o',
      label: 'PDF',
      position: 'left',
      className: 'minitype-pdf',
      onClick: event => {
        event.preventDefault()
        const link = document.createElement('a')
        link.href = new URL(pdf, gitbook.state.root).href
        if (navigator.pdfViewerEnabled) {
          // The browser can show a PDF itself: open it in a new tab, keeping the book.
          link.target = '_blank'
          link.rel = 'noopener'
        } else {
          link.download = pdf
        }
        link.click()
      },
    })
  })
})
