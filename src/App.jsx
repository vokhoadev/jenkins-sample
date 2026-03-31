import { useState } from 'react'
import reactLogo from './assets/react.svg'
import './App.css'

function App() {
  const [count, setCount] = useState(0)

  return (
    <main className="app">
      <img src={reactLogo} className="logo" alt="React" />
      <h1>React Sample - Lần 1</h1>
      <p className="hint">
        Sửa <code>src/App.jsx</code> và lưu — Vite sẽ hot reload.
      </p>
      <button type="button" onClick={() => setCount((c) => c + 1)}>
        Đếm: {count}
      </button>
    </main>
  )
}

export default App
