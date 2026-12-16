import React, { useState } from 'react';
import { call } from '../lib/api';
import { Brand } from './Common';

const ic =
  'lg-in w-full border border-slate-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:border-[#ee2a1e] focus:ring-4 focus:ring-red-100';

export function Login({ onLogin }) {
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [e, setE] = useState('');
  const [b, setB] = useState(false);

  const go = async (evt) => {
    if (evt) evt.preventDefault();
    setB(true);
    setE('');
    const r = await call('POST', '/api/login', { email: u.trim(), password: p });
    setB(false);
    if (r.error) {
      setE(r.error);
      return;
    }
    onLogin({ name: r.data.email, role: r.data.role });
  };

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2 bg-white">
      <div className="bg-[#151d2b] text-white p-8 lg:p-10 flex flex-col justify-between">
        <Brand />
        <div className="my-10">
          <h1 className="text-5xl lg:text-7xl font-black leading-[0.95] tracking-tight">
            Every tonne.
            <br />
            Every rupee.
            <br />
            <span className="text-[#ee2a1e]">One summary.</span>
          </h1>
          <p className="mt-6 text-slate-300 max-w-md">
            Track GGBS quantities and finances month by month across OEM, AVS and other customers.
          </p>
        </div>
        <svg viewBox="0 0 400 140" className="w-full max-w-md hidden lg:block" aria-hidden="true">
          <rect x="0" y="128" width="400" height="4" fill="#2d3748" />
          <path d="M30 128Q50 90 44 50H96Q90 90 110 128z" fill="#fff" />
          <rect x="44" y="50" width="52" height="6" fill="#ee2a1e" />
          <path d="M130 128Q150 90 144 50H196Q190 90 210 128z" fill="#fff" />
          <rect x="144" y="50" width="52" height="6" fill="#ee2a1e" />
          <circle cx="66" cy="36" r="11" fill="#94a3b8" opacity=".6" />
          <circle cx="84" cy="28" r="9" fill="#94a3b8" opacity=".5" />
          <circle cx="166" cy="36" r="11" fill="#94a3b8" opacity=".6" />
          <circle cx="184" cy="28" r="9" fill="#94a3b8" opacity=".5" />
          <rect x="230" y="70" width="90" height="58" fill="#2d3748" stroke="#fff" strokeWidth="2" />
          <path d="M270 78l-9 15h8l-4 15 13-19h-8l4-11z" fill="#fbbf24" />
          <rect x="338" y="30" width="16" height="98" fill="#fff" />
          <rect x="338" y="30" width="16" height="10" fill="#ee2a1e" />
          <rect x="338" y="52" width="16" height="10" fill="#ee2a1e" />
          <circle cx="346" cy="18" r="9" fill="#94a3b8" opacity=".5" />
        </svg>
      </div>

      <div className="flex items-center justify-center p-8">
        <form onSubmit={go} className="w-full max-w-md">
          <h2 className="text-4xl font-black">Sign in</h2>
          <p className="text-slate-500 mt-2 mb-8">Sign in with your registered account credentials.</p>

          <label className="block text-sm font-medium text-slate-600 mb-1">Email address</label>
          <input
            type="email"
            placeholder="admin@company.com"
            className={ic}
            value={u}
            onChange={(x) => setU(x.target.value)}
            required
          />

          <label className="block text-sm font-medium text-slate-600 mb-1 mt-5">Password</label>
          <input
            type="password"
            placeholder="Password"
            className={ic}
            value={p}
            onChange={(x) => setP(x.target.value)}
            required
          />

          {e && <p className="mt-3 text-sm font-semibold text-red-600">⚠ {e}</p>}

          <button
            type="submit"
            disabled={b}
            className="mt-6 w-full py-3 rounded-lg bg-[#ee2a1e] text-white font-bold hover:bg-[#c81f14] disabled:opacity-50 cursor-pointer"
          >
            {b ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
