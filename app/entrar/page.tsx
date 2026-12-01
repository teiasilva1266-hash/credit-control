import {getChatGPTUser,chatGPTSignOutPath} from '../chatgpt-auth';
export const dynamic='force-dynamic';
export default async function SignIn(){
 const user=await getChatGPTUser();
 return <main className="public-credit"><nav><a href="/conhecer">Credit Control</a><a href="/conhecer">Conheça o sistema</a></nav><section className="access-card"><span className="public-eyebrow">Sua conta · Seus registros</span><h1>Entre no seu controle financeiro.</h1><p>Cada conta tem seus próprios clientes, empréstimos, acordos e backups. Uma conta nova começa sem os dados de outros usuários.</p>
 {user?<><div className="access-current"><small>Conta conectada</small><strong>{user.email}</strong></div><div className="public-actions"><a className="public-primary" href="/">Abrir meu painel</a><a className="public-secondary" href={chatGPTSignOutPath('/entrar')} target="_top">Sair para trocar de conta</a></div></>:<div className="public-actions"><p>Não foi possível validar o login do Cloudflare Access. Saia e entre novamente com um e-mail autorizado.</p><a className="public-primary" href={chatGPTSignOutPath('/entrar')} target="_top">Sair e entrar novamente</a></div>}
 <details><summary>Como entrar com outro e-mail?</summary><p>A entrada é protegida pelo Cloudflare Access. Use um e-mail autorizado. Para trocar de conta, saia e entre com outro e-mail autorizado; se o navegador reutilizar a conta anterior, abra uma janela anônima.</p><p>O Credit Control não recebe nem armazena a senha da sua conta.</p></details>
 <p className="public-note">Para acessar os mesmos registros no PC e no celular, use a mesma conta. Contas diferentes não compartilham o painel.</p></section></main>;
}
