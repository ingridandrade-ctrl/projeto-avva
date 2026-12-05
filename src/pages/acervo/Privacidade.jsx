import { Link } from 'react-router-dom'
import './AcervoPage.css'
import './Privacidade.css'

// Política de privacidade da página de vendas (LGPD): o que a página coleta, pra quê,
// com quem compartilha e como a pessoa pede acesso ou exclusão.
export default function Privacidade() {
  return (
    <main className="lp lp-priv">
      <div className="lp-container lp-container--narrow">
        <p className="lp-priv__volta"><Link to="/acervo-de-anuncios">← Voltar pra página</Link></p>
        <h1>Política de privacidade</h1>
        <p className="lp-priv__data">Vale pra metodoavva.com e pras páginas de venda do Método AVVA. Atualizada em dezembro de 2026.</p>

        <h2>O que a gente coleta</h2>
        <p><strong>Quando você navega:</strong> endereço IP, tipo de aparelho e navegador, cidade aproximada, as páginas e seções que você viu, de onde você veio (por exemplo, um anúncio) e um identificador anônimo de visita guardado no seu navegador. Isso inclui os cookies do Pixel da Meta e, quando ligado, o Microsoft Clarity, que grava como a página é usada sem registrar o que você digita.</p>
        <p><strong>Quando você compra:</strong> nome, e-mail, telefone, CPF e endereço, informados por você no checkout da Cakto, mais os dados do pedido.</p>

        <h2>Pra que a gente usa</h2>
        <ul>
          <li>Entregar o produto e liberar o seu acesso à área de membros.</li>
          <li>Medir quais anúncios e páginas trazem visitas e vendas, pra investir melhor.</li>
          <li>Mostrar anúncios relevantes pra quem já visitou a página, pela Meta (Facebook e Instagram).</li>
          <li>Entender onde as pessoas param de ler, pra melhorar a página.</li>
          <li>Mandar os e-mails da compra e do acesso.</li>
        </ul>

        <h2>Com quem a gente compartilha</h2>
        <p>Só com as empresas que fazem o serviço funcionar, cada uma com a própria política: <strong>Meta</strong> (medição e anúncios; e-mail, telefone e nome vão com hash, que não permite ler o dado), <strong>Cakto</strong> (pagamento), <strong>Vercel</strong> e <strong>Supabase</strong> (hospedagem e banco de dados) e <strong>Microsoft Clarity</strong> (mapa de uso da página). A gente não vende nem cede os seus dados pra mais ninguém.</p>

        <h2>Por quanto tempo</h2>
        <p>Os dados de navegação ficam por até 12 meses. Os dados da compra ficam pelo tempo do seu acesso e pelo prazo que a lei exige pra documentos fiscais.</p>

        <h2>Seus direitos</h2>
        <p>Pela LGPD, você pode pedir a qualquer momento pra saber quais dados a gente tem sobre você, corrigir, apagar ou pedir que a gente pare de usar pra anúncios. É só escrever pra <a href="mailto:suporte@metodoavva.com">suporte@metodoavva.com</a>. A gente responde em até 15 dias.</p>
        <p>Pra sair dos anúncios da Meta, você também pode ajustar as preferências de anúncios na sua conta do Facebook ou do Instagram.</p>

        <h2>Cookies</h2>
        <p>Dá pra bloquear cookies no navegador. A página continua funcionando, só a medição fica menos precisa.</p>
      </div>
    </main>
  )
}
