// Native SVG rendering of Kinefold's BodyChart in the 180 x 360 view box.
// Front and rear use the owner's Motion anatomical vector art; lateral views match its exact height,
// haircut, hairline stroke weight, and light/dark muscle-panel styling.
import { G, Path, Text as SvgText } from 'react-native-svg'
import { useTheme } from './palette'
import { frontBody, rearBody } from './motion-body'

const sideBodyPath = `M 85 26.5
 C 78 26.5 73.5 32 73 40
 L 72.5 44 L 70.2 49.5 Q 69.8 51.2 72.2 51.5
 L 72.4 54.5 Q 71.7 55.8 73 57
 Q 72.8 60.5 76.2 62.5
 L 81 63.5 L 80 74
 C 77.5 78.5 70 83 66.5 92
 C 63.5 101 64.5 112 68 121
 C 70 128 69.5 137 70.5 147
 C 71 155 70 163 70.5 172
 C 71 183 71.5 196 72.5 209
 C 73.5 223 76 237 78 247
 C 77.5 251 78 256 79.8 260
 C 81 268 81.5 281 81.5 295
 C 81.5 307 81 316 79.5 322
 C 75.5 326 66.5 330 60.5 333
 Q 58 335 61 336.5
 L 98.5 336.5
 Q 103.5 336.5 103 331
 C 102.5 326 100 322 99.5 316
 C 99 308 102 299 105.5 288
 C 108 278 107.5 267 103 257
 C 101.5 253 101.5 248 103.5 243
 C 108 230 111.5 213 113 196
 C 114.5 182 114.5 169 109.5 158
 C 106.5 152 105.5 145 107 137
 C 109.5 124 113 110 112 96
 C 111 84 105.5 76 101 70.5
 L 99.5 61
 C 103.5 55 105.5 47 105 39
 C 104.5 30 96.5 25.5 85 26.5 Z`

const sideHairPath = `M 74 37.5
 C 73.5 31 76.5 25.5 83 24.5
 C 89.5 23.8 97.5 25 102.5 29.5
 C 105.5 32.5 106 37 105.5 42
 C 105 46.5 103 50.5 100 53
 C 99 48 96.5 44.5 92.5 43.5
 L 90.5 45 L 89 41
 C 86.5 37.5 83 36.2 78.5 36.5
 C 76.5 36.7 75 37 74 37.5 Z`

const sideBodyFills = [
  `M 67.5 92 C 72 86.5 80 86.5 84.5 92 L 83.5 117 C 77.5 120.5 70.5 118.5 68 113 C 66 106 66 98 67.5 92 Z`,
  `M 71.5 125 C 76 124 82 126 84 132 L 84 163 C 78.5 165 73 161 71.5 154 Z`,
  `M 98 86 C 105.5 89 110 98 109.5 111 C 108.5 123 105 134 100.5 143 L 96.5 135 L 97.5 95 Z`,
  `M 90 162 C 98 158 108.5 163 111.5 175 C 113 186 111.5 198 106 204 C 98.5 206 90 202 88 192 C 87 182 87.5 170 90 162 Z`,
  `M 73.5 190 C 80.5 188 87.5 195 89.5 209 C 90.5 224 88.5 239 84.5 248 C 79 246 75 232 73.5 215 Z`,
  `M 94.5 204 C 101 203 108 206 109 216 C 108 230 104.5 242 100 249 C 95.5 245 93.5 226 94.5 204 Z`,
  `M 94 262 C 100.5 263 106 273 105 285 C 103 296 99.5 304 95.5 307 C 93 296 92.5 277 94 262 Z`,
  `M 82.5 265 C 86.5 266 89.5 276 89.5 290 C 89.5 302 87.5 312 84.5 316 C 82.5 305 82 282 82.5 265 Z`,
]

const sideBodyLines = [
  `M 90 45.5 C 92.5 44.5 93.5 47.5 92.5 50.5 C 92 52.5 90.5 53.5 89.5 52.5`,
  `M 81 63.5 Q 86.5 63 90 58`,
  `M 91.5 56 C 89.5 65 86.5 73 83.5 80`,
  `M 73 128 Q 78 130 81.5 133 M 73 136 Q 78 138 81.5 141 M 73 144 Q 78 146 81.5 149`,
  `M 90 198 L 92 248`,
  `M 79.8 247 Q 83.5 251 80.8 258`,
]

const sideArmOutline = `M 94 81
 C 86.5 82 83 89 83 98
 C 83 107 84 118 84.5 129
 C 84.5 137 83.5 144 82.5 153
 C 81.5 163 80.5 174 80 183
 C 78.5 188 76.8 193 76.8 199
 C 76.8 204 78.2 208 79.7 208
 C 81 208 81.7 204 82.2 199
 C 82.7 203 83.7 208 85.2 208
 C 86.7 208 87.7 203 88.2 196
 C 88.7 191 89.2 186 89.2 182
 C 91.2 172 93.8 160 95.8 148
 C 97.3 139 98.5 131 99 122
 C 100.5 111 102 100 101 91
 C 100 84 97.5 81 94 81 Z`

const sideArmFills = [
  `M 94 82 C 87.5 83 84.2 90 84.2 99 C 85.2 105 89.5 109.5 93.8 109.5 C 98 108.5 100.2 102 100.2 93 C 99.7 86 97.2 82 94 82 Z`,
  `M 85.2 108 C 87.5 109 90.5 112 91 120 C 91 128 89.5 135 86.8 137 C 85.2 132 84.7 119 85.2 108 Z`,
  `M 93.5 110 C 97 110 99 115 98.5 124 C 98 131 96 137 93.5 138 C 92.5 130 92.5 119 93.5 110 Z`,
  `M 85 142 C 89.2 141 93.8 143 94.2 152 C 93.2 163 90.8 173 88.2 179 C 85.2 177 83.7 163 85 142 Z`,
]

export function Figure({ view, labels = true }: { view: string; labels?: boolean }) {
  const c = useTheme()
  const baseFill = c.paper
  const muscleFill = c.dark ? '#1d2829' : '#eef3f4'
  const ink = c.dark ? '#9cb4b8' : '#233f44'
  const lateral = view === 'Left' || view === 'Right'
  if (lateral) {
    return (
      <G transform={view === 'Right' ? 'translate(180 0) scale(-1 1)' : undefined}>
        <Path
          d={sideBodyPath}
          fill={baseFill}
          stroke={ink}
          strokeWidth={1.05}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {sideBodyFills.map((d, i) => (
          <Path
            key={'sf' + i}
            d={d}
            fill={muscleFill}
            stroke={ink}
            strokeWidth={0.68}
            strokeLinejoin="round"
          />
        ))}
        {sideBodyLines.map((d, i) => (
          <Path
            key={'sl' + i}
            d={d}
            fill="none"
            stroke={ink}
            strokeWidth={0.72}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        <Path d={sideHairPath} fill={ink} />
        <Path
          d={sideArmOutline}
          fill={baseFill}
          stroke={ink}
          strokeWidth={1.05}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {sideArmFills.map((d, i) => (
          <Path
            key={'sa' + i}
            d={d}
            fill={muscleFill}
            stroke={ink}
            strokeWidth={0.68}
            strokeLinejoin="round"
          />
        ))}
      </G>
    )
  }
  const body = view === 'Front' ? frontBody : rearBody
  return (
    <>
      <G transform={`translate(${body.tx} ${body.ty}) scale(${body.scale})`}>
        {body.fills.map((d, i) => (
          <Path key={'f' + i} d={d} fill={muscleFill} />
        ))}
        {body.ink.map((d, i) => (
          <Path key={'i' + i} d={d} fill={ink} fillRule="evenodd" />
        ))}
      </G>
      {labels && (
        <G fill={c.muted} fontSize={12} textAnchor="middle">
          <SvgText x="18" y="28">
            {view === 'Front' ? 'R' : 'L'}
          </SvgText>
          <SvgText x="162" y="28">
            {view === 'Front' ? 'L' : 'R'}
          </SvgText>
        </G>
      )}
    </>
  )
}
