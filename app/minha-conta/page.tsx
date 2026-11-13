import {getChatGPTUser,chatGPTSignInPath} from '../chatgpt-auth';
import {redirect} from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function MinhaConta() {
  const user = await getChatGPTUser();
  if (!user) redirect(chatGPTSignInPath('/minha-conta'));
  return <main style={{maxWidth:720,margin:'48px auto',padding:'0 20px',fontFamily:'system-ui'}}>
    <a href="/">← Voltar ao Credit Control</a>
    <h1>Minha conta</h1>
    <p>Confira qual conta ChatGPT está vinculada aos seus registros.</p>
    <section style={{border:'1px solid #cbd5e1',borderRadius:12,padding:24}}>
      <h2>Conta conectada</h2>
      <p><strong>E-mail:</strong> {user.email}</p>
      <p><strong>Nome:</strong> {user.displayName}</p>
    </section>
    <section style={{marginTop:24,border:'1px solid #cbd5e1',borderRadius:12,padding:24}}>
      <h2>Transferir administração</h2>
      <p>Para transferir seus clientes, empréstimos, acordos e backups para outra conta ChatGPT, será necessária a confirmação segura das duas contas.</p>
      <p><strong>Transferência indisponível nesta versão de testes.</strong> Nenhum dado será movido ou excluído.</p>
      <p>Não tente transferir os dados apenas alterando o endereço de e-mail: os registros são vinculados à identidade da conta.</p>
    </section>
  </main>;
}
