// Keep existing light colors as fallbacks and resolve their dark roles at build time.
// One semantic palette also covers custom properties in the older feature stylesheets.
export function themeTokens() {
  return {
    postcssPlugin: 'kinefold-theme',
    Once(root) {
      if (root.source.input.file?.endsWith('theme.css')) return
      root.walkDecls((d) => {
        const text =
          ['color', 'fill', 'stroke', '-webkit-text-fill-color'].includes(d.prop) ||
          /-(ink|green|muted)$/.test(d.prop)
        const edge = d.prop.startsWith('border') || d.prop === 'outline' || d.prop.endsWith('-line')
        const surface = d.prop.startsWith('background') || d.prop.endsWith('-paper')
        if (!(text || edge || surface) || d.value.includes('url(')) return
        d.value = d.value.replace(/#[a-f0-9]{3,8}\b|\bwhite\b/gi, (token) => {
          let hex = token === 'white' ? 'ffffff' : token.slice(1)
          if (hex.length === 3)
            hex = hex
              .split('')
              .map((x) => x + x)
              .join('')
          if (hex.length < 6) return token
          const [r, g, b] = hex.match(/../g).map((x) => parseInt(x, 16))
          const light = (r * 3 + g * 6 + b) / 10
          let role
          if (text) {
            if (light > 225) return token
            role =
              r > g + 32
                ? g > b + 22
                  ? 'warn'
                  : 'danger'
                : g > r + 45
                  ? 'accent'
                  : light < 80
                    ? 'ink'
                    : 'muted'
          } else if (edge) {
            if (light < 155) return token
            role = 'line'
          } else {
            if (light < 165) return token
            role =
              hex.length === 8
                ? 'glass'
                : d.parent.selector === ':root'
                  ? 'page'
                  : light > 251
                    ? 'paper'
                    : g - r > 10
                      ? 'mint'
                      : 'wash'
          }
          return 'var(--' + role + ', ' + token + ')'
        })
      })
    },
  }
}
