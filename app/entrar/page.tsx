import { getChatGPTUser, chatGPTSignOutPath, isCloudflareAccessMode } from "../chatgpt-auth";

export const dynamic = "force-dynamic";

export default async function SignIn() {
  const user = await getChatGPTUser();
  const accessMode = isCloudflareAccessMode();
  const signOutPath = accessMode ? await chatGPTSignOutPath("/entrar") : "/entrar";

  return (
    <main className="public-credit">
      <nav>
        <a href="/conhecer">Credit Control</a>
        <a href="/conhecer">Conheça o sistema</a>
      </nav>
      <section className="access-card">
        <span className="public-eyebrow">Sua conta · Seus registros</span>
        <h1>Entre no seu controle financeiro.</h1>
        <p>
          Cada conta tem seus próprios clientes, empréstimos, acordos e backups.
          Uma conta nova começa sem os dados de outros usuários.
        </p>

        {user ? (
          <>
            <div className="access-current">
              <small>Conta conectada</small>
              <strong>{user.email}</strong>
            </div>
            <div className="public-actions">
              <a className="public-primary" href="/">Abrir meu painel</a>
              {accessMode ? (
                <a className="public-secondary" href={signOutPath} target="_top">
                  Sair para trocar de conta
                </a>
              ) : (
                <p className="public-note">
                  A sessão é fornecida pelo ambiente de hospedagem. Para trocar de conta,
                  encerre a sessão nesse ambiente e abra o Credit Control novamente.
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="public-actions">
            <p>
              Não foi possível identificar uma sessão autenticada nesta publicação.
              {accessMode
                ? " Entre com um e-mail autorizado pelo Cloudflare Access."
                : " Abra o aplicativo pelo ambiente de hospedagem que fornece sua identidade. O login do Cloudflare Access não está habilitado neste Worker."}
            </p>
            {accessMode ? (
              <a className="public-primary" href={signOutPath} target="_top">
                Sair e entrar novamente
              </a>
            ) : (
              <a className="public-primary" href="/entrar">
                Tentar novamente
              </a>
            )}
          </div>
        )}

        <details>
          <summary>Como entrar com outro e-mail?</summary>
          <p>
            {accessMode
              ? "A entrada é protegida pelo Cloudflare Access. Use um e-mail autorizado. Se o navegador reutilizar a conta anterior, abra uma janela anônima."
              : "A identidade é fornecida pelo ambiente de hospedagem. Troque a conta nesse ambiente e depois abra novamente o Credit Control."}
          </p>
          <p>O Credit Control não recebe nem armazena a senha da sua conta.</p>
        </details>
        <p className="public-note">
          Para acessar os mesmos registros no PC e no celular, use a mesma conta.
          Contas diferentes não compartilham o painel.
        </p>
      </section>
    </main>
  );
}
