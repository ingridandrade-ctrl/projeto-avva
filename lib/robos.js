// Visitas que não são pessoas: os servidores da Meta que abrem a página pra revisar o anúncio
// e checar o link. Entram com fbclid, rolam e clicam, e sujam o painel e o Pixel.
// Reconhecemos pelas faixas de IP registradas no nome da Meta (AS32934) e pelo navegador
// que ela declara quando não finge ser pessoa.
const PREFIXOS_META = [
  '31.13.', '66.220.', '69.63.', '69.171.', '74.119.', '103.4.9', '129.134.', '157.240.', '163.70.',
  '173.252.', '179.60.19', '185.60.21', '185.89.21', '204.15.2', '57.141.', '57.144.',
  '2a03:2880', '2620:0:1c', '2401:db00', '2620:10d:c0',
]
const NAVEGADORES_ROBO = /facebookexternalhit|facebot|meta-externalagent|facebookcatalog|headlesschrome|lighthouse|bot\b|crawler|spider/i

export function ehIpDaMeta(ip = '') {
  const v = String(ip || '').toLowerCase()
  return PREFIXOS_META.some(p => v.startsWith(p))
}

// Diz se a visita é robô. Só IP e navegador: país não entra, porque tem cliente morando fora.
export function ehRobo({ ip, ua }) {
  if (ehIpDaMeta(ip)) return 'ip_meta'
  if (NAVEGADORES_ROBO.test(String(ua || ''))) return 'navegador_robo'
  return null
}
