// Supabase Auth uses an explicit set for each required character class.
const simbolos = "!@#$%^&*()_+-=[]{};':\"|<>?,./`~";

export function requisitosSenha(senha: string) {
  return [
    { label: "12 or more characters", ok: Array.from(senha).length >= 12 },
    {
      label: "A–Z and a–z",
      ok: /[A-Z]/.test(senha) && /[a-z]/.test(senha),
    },
    { label: "A number (0–9)", ok: /[0-9]/.test(senha) },
    {
      label: "A symbol like ! or @",
      ok: Array.from(senha).some((c) => simbolos.includes(c)),
    },
  ];
}

export function senhaValida(senha: string) {
  return requisitosSenha(senha).every((item) => item.ok);
}
