import { getChatGPTUser } from '../chatgpt-auth';
export const dynamic = 'force-dynamic';
export default async function SignIn() {
  const user = await getChatGPTUser();
  return <main className="public-credit"><nav><a href="/conhecer">Credit Control</a><a href="/conhecer">Conheça o sistema</a></nav><section className="access-card"><span className="public-eyebrow">Sua conta · Seus registros</span><h1>Acesso protegido ao Credit Control.</h1><p>O sistema usa uma credencial própria de acesso e mantém a carteira em um banco PostgreSQL dedicado.</p>
    {user ? <><div className="access-current"><small>Conta conectada</small><strong>{user.email}</strong></div><div className="public-actions"><a className="public-primary" href="/">Abrir meu painel</a></div></> : <p>O acesso não foi validado. Atualize a página e informe as credenciais autorizadas pelo navegador.</p>}
    <details><summary>Como trocar a senha de acesso?</summary><p>O administrador altera as variáveis CC_BASIC_AUTH_USER e CC_BASIC_AUTH_PASSWORD no painel de implantação. Não envie essas credenciais por mensagem.</p></details>
    <p className="public-note">Use sempre o mesmo acesso para abrir a mesma carteira no computador e no celular.</p></section></main>;
}
