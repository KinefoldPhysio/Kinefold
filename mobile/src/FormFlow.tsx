import React, { useState } from 'react'
import { Context, createForm } from './field-order'
export function FormFlow({ children }: { children: React.ReactNode }) {
  const [form] = useState(createForm)
  return <Context.Provider value={form}>{children}</Context.Provider>
}
