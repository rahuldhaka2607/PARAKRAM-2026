import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
const Theme = createContext({ dark: false, toggle: () => {} })
export const useTheme = () => useContext(Theme)
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(() => localStorage.getItem('rw-theme') === 'dark')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('rw-theme', dark ? 'dark' : 'light')
  }, [dark])
  return (
    <Theme.Provider value={{ dark, toggle: () => setDark((d) => !d) }}>{children}</Theme.Provider>
  )
}
