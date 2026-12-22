import type { Nota } from "./types";

// Use local calendar days, including days with a daylight-saving transition.
export function diaLocal(data: Date) {
  return Date.UTC(data.getFullYear(), data.getMonth(), data.getDate()) / 86400000;
}

// Keep the verse available offline and independent of AI quotas.
// References saved with notes use the same Portuguese names as the Bible reader.
const versos = [
  ["Lamentações 3:21", "Quero trazer à memória o que me pode dar esperança.", "Lamentations 3:21", "This I recall to my mind, therefore have I hope."],
  ["Salmos 23:1", "O Senhor é o meu pastor, nada me faltará.", "Psalm 23:1", "The Lord is my shepherd; I shall not want."],
  ["1 João 4:19", "Nós o amamos porque ele nos amou primeiro.", "1 John 4:19", "We love him, because he first loved us."],
  ["Salmos 56:3", "Em qualquer tempo em que eu temer, confiarei em ti.", "Psalm 56:3", "What time I am afraid, I will trust in thee."],
  ["Mateus 5:9", "Bem-aventurados os pacificadores, porque eles serão chamados filhos de Deus.", "Matthew 5:9", "Blessed are the peacemakers: for they shall be called the children of God."],
  ["Salmos 119:105", "Lâmpada para os meus pés é tua palavra e luz, para o meu caminho.", "Psalm 119:105", "Thy word is a lamp unto my feet, and a light unto my path."],
  ["Salmos 54:2", "Ó Deus, ouve a minha oração, inclina os teus ouvidos às palavras da minha boca.", "Psalm 54:2", "Hear my prayer, O God; give ear to the words of my mouth."],
  ["Salmos 37:5", "Entrega o teu caminho ao Senhor, confia nele, e ele tudo fará.", "Psalm 37:5", "Commit thy way unto the Lord; trust also in him; and he shall bring it to pass."],
  ["João 14:1", "Não se turbe o vosso coração. Credes em Deus, crede também em mim.", "John 14:1", "Let not your heart be troubled: ye believe in God, believe also in me."],
  ["Salmos 46:1", "Deus é o nosso refúgio e fortaleza, socorro bem presente na angústia.", "Psalm 46:1", "God is our refuge and strength, a very present help in trouble."],
  ["Romanos 12:12", "Alegrai-vos na esperança, sede pacientes na tribulação, perseverai na oração.", "Romans 12:12", "Rejoicing in hope; patient in tribulation; continuing instant in prayer."],
  ["Provérbios 16:3", "Confia ao Senhor as tuas obras, e teus pensamentos serão estabelecidos.", "Proverbs 16:3", "Commit thy works unto the Lord, and thy thoughts shall be established."],
  ["Mateus 5:8", "Bem-aventurados os limpos de coração, porque eles verão a Deus.", "Matthew 5:8", "Blessed are the pure in heart: for they shall see God."],
  ["Salmos 121:2", "O meu socorro vem do Senhor, que fez o céu e a terra.", "Psalm 121:2", "My help cometh from the Lord, which made heaven and earth."],
  ["1 Coríntios 16:14", "Todas as vossas coisas sejam feitas com amor.", "1 Corinthians 16:14", "Let all your things be done with charity."],
  ["Salmos 118:24", "Este é o dia que fez o Senhor. Regozijemo-nos e alegremo-nos nele.", "Psalm 118:24", "This is the day which the Lord hath made; we will rejoice and be glad in it."],
  ["Hebreus 13:8", "Jesus Cristo é o mesmo ontem, e hoje, e eternamente.", "Hebrews 13:8", "Jesus Christ the same yesterday, and to day, and for ever."],
  ["Salmos 25:4", "Faze-me saber os teus caminhos, Senhor. Ensina-me as tuas veredas.", "Psalm 25:4", "Shew me thy ways, O Lord; teach me thy paths."],
  ["Filipenses 4:4", "Regozijai-vos sempre no Senhor. Outra vez digo, regozijai-vos.", "Philippians 4:4", "Rejoice in the Lord alway: and again I say, Rejoice."],
  ["Salmos 62:5", "Ó minha alma, espera somente em Deus, porque dele vem a minha esperança.", "Psalm 62:5", "My soul, wait thou only upon God; for my expectation is from him."],
  ["1 Pedro 5:7", "Lançando sobre ele toda a vossa ansiedade, porque ele tem cuidado de vós.", "1 Peter 5:7", "Casting all your care upon him; for he careth for you."],
  ["Salmos 150:6", "Tudo quanto tem fôlego louve ao Senhor. Louvai ao Senhor.", "Psalm 150:6", "Let every thing that hath breath praise the Lord. Praise ye the Lord."],
  ["Provérbios 3:6", "Reconhece-o em todos os teus caminhos, e ele endireitará as tuas veredas.", "Proverbs 3:6", "In all thy ways acknowledge him, and he shall direct thy paths."],
  ["Mateus 5:4", "Bem-aventurados os que choram, porque eles serão consolados.", "Matthew 5:4", "Blessed are they that mourn: for they shall be comforted."],
  ["Salmos 34:8", "Provai e vede que o Senhor é bom. Bem-aventurado o homem que nele confia.", "Psalm 34:8", "O taste and see that the Lord is good: blessed is the man that trusteth in him."],
  ["Romanos 12:21", "Não te deixes vencer do mal, mas vence o mal com o bem.", "Romans 12:21", "Be not overcome of evil, but overcome evil with good."],
  ["Salmos 51:10", "Cria em mim, ó Deus, um coração puro e renova em mim um espírito reto.", "Psalm 51:10", "Create in me a clean heart, O God; and renew a right spirit within me."],
  ["Filipenses 4:13", "Posso todas as coisas em Cristo que me fortalece.", "Philippians 4:13", "I can do all things through Christ which strengtheneth me."],
  ["Salmos 126:3", "Grandes coisas fez o Senhor por nós, e, por isso, estamos alegres.", "Psalm 126:3", "The Lord hath done great things for us; whereof we are glad."],
  ["Marcos 13:31", "Passará o céu e a terra, mas as minhas palavras não passarão.", "Mark 13:31", "Heaven and earth shall pass away: but my words shall not pass away."],
  ["Salmos 31:24", "Esforçai-vos, e ele fortalecerá o vosso coração, vós todos que esperais no Senhor.", "Psalm 31:24", "Be of good courage, and he shall strengthen your heart, all ye that hope in the Lord."],
] as const;

export function versiculoDoDia(dia: number, locale: string) {
  // Begin the rotation with the passage that inspired Second Brain.
  const inicio = Date.UTC(2026, 11, 22) / 86400000;
  const indice = ((dia - inicio) % versos.length + versos.length) % versos.length;
  const [ref, pt, enRef, en] = versos[indice];
  return { ref, rotulo: locale === "pt-BR" ? ref : enRef, texto: locale === "pt-BR" ? pt : en };
}

export function lembrancaDoDia<T extends Pick<Nota, "created_at" | "conteudo">>(notas: T[], dia: number) {
  const anteriores = notas.filter(n => diaLocal(new Date(n.created_at)) < dia && n.conteudo.trim());
  if (!anteriores.length) return null;
  const nota = anteriores[dia % anteriores.length];
  return { nota, dias: dia - diaLocal(new Date(nota.created_at)) };
}
