import {getChatGPTUser,chatGPTSignInPath,chatGPTSignOutPath} from '../chatgpt-auth';
export const dynamic='force-dynamic';
export default async function SignIn(){
 const user=await getChatGPTUser();
 return <main className="public-credit"><nav><a href="/conhecer">Credit Control</a><a href="/conhecer">Conheça o sistema</a></nav><section className="access-card"><span className="public-eyebrow">Sua conta · Seus registros</span><h1>Entre no seu controle financeiro.</h1><p>Cada conta tem seus próprios clientes, empréstimos, acordos e backups. Uma conta nova começa sem os dados de outros usuários.</p>
 {user?<><div className="access-current"><small>Conta conectada</small><strong>{user.email}</strong></div><div className="public-actions"><a className="public-primary" href="/">Abrir meu painel</a><a className="public-secondary" href={chatGPTSignOutPath('/entrar')} target="_top">Sair para trocar de conta</a></div></>:<div className="public-actions"><a className="public-primary" href={chatGPTSignInPath('/')} target="_top">Entrar com minha conta do ChatGPT</a></div>}
 <details><summary>Como entrar com outro e-mail?</summary><p>A entrada é feita pelo ChatGPT. Use a conta do ChatGPT vinculada ao e-mail desejado. Se o provedor entrar automaticamente na conta anterior, abra este endereço em uma janela anônima e faça login com a outra conta.</p><p>O Credit Control não possui senha própria. Não é necessário compartilhar a senha da conta de outra pessoa.</p></details>
 <p className="public-note">Para acessar os mesmos registros no PC e no celular, use a mesma conta. Contas diferentes não compartilham o painel.</p></section></main>;
}
