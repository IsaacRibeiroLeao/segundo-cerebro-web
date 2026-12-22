import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/LegalDocument";
import { SUPPORT_EMAIL } from "@/lib/legal";
import { BILLING_PLANS } from "@/lib/billing-plans";
const price=(amount:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(amount/100);
export const metadata: Metadata={title:"Condições de Assinatura | Second Brain"};
export default function Page(){return <LegalDocument title="Condições de Assinatura">
  <p>Estas condições complementam os <Link href="/termos">Termos de Uso</Link> para a contratação do Second Brain Pro. Confira sempre a oferta apresentada antes de concluir o pagamento.</p>
  <h2>1. Preço e periodicidade</h2><div className="sc-legal-prices">
    <div><strong>Pro mensal</strong><b>{price(BILLING_PLANS.monthly.amountCents)}</b><span>por mês, com renovação mensal</span></div>
    <div><strong>Pro anual</strong><b>{price(BILLING_PLANS.annual.amountCents)}</b><span>por ano, cobrança anual integral e renovação anual</span></div>
  </div><p>Os valores são em reais. O plano anual não é uma cobrança mensal parcelada pelo Second Brain. O checkout informa o valor e a frequência antes da contratação. O Pro possui limites de uso de IA, exibidos no Perfil → Assinatura, e requer as autorizações de privacidade específicas para utilizar IA.</p>
  <h3>Oferta de lançamento do Pro mensal</h3>
  <p>Para as 10 primeiras contas que assinarem o Pro mensal pela oferta, cada uma das três primeiras mensalidades custa R$ 9,90. A partir da quarta, a renovação automática passa a R$ 14,90 por mês até o cancelamento. A oferta vale uma vez por conta e não se aplica ao plano anual nem a assinaturas ou checkouts anteriores.</p>
  <p>Ao iniciar o checkout promocional, você reserva uma vaga. Conclua em até 24 horas. Após esse prazo, checkouts pendentes podem ser cancelados e a vaga liberada. Se as vagas acabarem, será preciso revisar o preço normal antes de continuar. O cancelamento da assinatura encerra o benefício.</p>
  <h2>2. Pagamento e ativação</h2><p>Os pagamentos são processados pelo Mercado Pago, que informa as opções disponíveis e solicita as autorizações necessárias. O acesso pago é ativado após confirmação da cobrança elegível. Uma inscrição ou pagamento pendente não significa pagamento aprovado. Não forneça dados do cartão pelo formulário de feedback.</p>
  <h2>3. Renovação automática</h2><p>A assinatura renova automaticamente na periodicidade selecionada, até cancelamento, sujeito à confirmação do pagamento. Se uma cobrança não for aprovada, o acesso pago pode não ser ativado ou expirar após o período já pago. Alterações relevantes de preço devem ser comunicadas previamente ao consumidor, de acordo com a legislação e a contratação.</p>
  <h2>4. Cancelamento da renovação</h2><p>Em <Link href="/perfil#assinatura">Perfil → Assinatura</Link>, escolha cancelar e confirme. A renovação futura será interrompida após confirmação do cancelamento; normalmente o acesso pago continua até o fim do período quitado. Se a confirmação falhar, contate o suporte. Cancelar a renovação não exclui automaticamente sua conta e não substitui um pedido de restituição.</p>
  <h2>5. Direito de arrependimento e reembolso</h2><p>Nas contratações online, o consumidor pode exercer o direito de arrependimento em até sete dias contados da contratação ou do recebimento do serviço, conforme o art. 49 do Código de Defesa do Consumidor. Nesse caso, a restituição dos valores observará a legislação, sem ônus ao consumidor. Solicite por <Link href="/perfil#feedback">Perfil → Feedback e suporte → Cobrança ou reembolso</Link>, ou pelo e-mail <a href={"mailto:"+SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a>. Informe apenas o e-mail da conta e a descrição do pedido; não envie dados de cartão. O formulário confirma o recebimento e permite acompanhar o status. Se necessário, a equipe acionará o Mercado Pago para interromper a cobrança e restituir os valores devidos.</p>
  <p>Fora do período de arrependimento, aplicam-se as condições da contratação e os demais direitos previstos em lei, inclusive em caso de falha na prestação do serviço ou cobrança indevida.</p>
  <h2>6. Suporte</h2><p>Solicitações de consumo recebem manifestação em até cinco dias, sem prejuízo de prazos legais específicos. Se o serviço deixar de atender ao contratado, procure o suporte para avaliação e solução conforme a legislação aplicável. Você pode guardar uma cópia desta página e consultar seu comprovante no Mercado Pago.</p>
</LegalDocument>}
