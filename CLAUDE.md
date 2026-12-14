# Regras de publicação (economia de créditos no Netlify)

O Netlify publica em produção (radiorama.com.br) tudo que entra na branch
`claude/radiorama-repo-access-29xlqj`. Cada publicação em produção custa
15 créditos, e o plano gratuito tem só 300 por mês: se acabarem, o site sai do ar.

- Faça todas as alterações na branch `dev`. Pode dar quantos pushes precisar:
  os deploys de branch e os Deploy Previews são gratuitos.
- Nunca faça push direto na branch de produção.
- Só faça o merge de `dev` na branch de produção quando o Dr. Adriano pedir,
  juntando várias mudanças num único merge. Há também uma publicação
  automática agendada nos dias 1 e 16 de cada mês, que leva a `dev` para produção.
- Para conferir antes de publicar, use o deploy da branch:
  https://dev--radiorama.netlify.app (exige login no Netlify).
