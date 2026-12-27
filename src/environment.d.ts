import 'react'

declare module 'react' {
  interface CSSProperties {
    [variable: `--${string}`]: string | number
  }
}

declare global {
  interface Window {
    Capacitor?: typeof import('@capacitor/core').Capacitor
  }
  namespace Express {
    interface Request {
      actor?: { id: string, email: string }
      testSession?: { sessionId: string, aal: string }
    }
  }
}
