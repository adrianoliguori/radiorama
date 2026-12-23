# radiorama

Portal de ferramentas de radiologia, publicado em https://radiorama.netlify.app.

| Caminho | Ferramenta |
|---|---|
| `/` | Página inicial: escolha da ferramenta |
| `/contraste/` | Contraste iodado e gadolínio: função renal, doses, reações e preparo |
| `/pedir-exames/` | Pedir Radiologia: montar requisição, qual exame pedir, segurança, treino |
| `/rads/` | Classificações: TI-RADS, APENDIC-RADS, nefrometria R.E.N.A.L., O-RADS RM, massa uterina leiomioma × sarcoma pela difusão em 1,5 T (`/rads/#utero`), VI-RADS, PI-RADS v2.1, PI-QUAL v2, nódulo adrenal na RM e na TC (`/rads/#adrenal`) e PCI de carcinomatose peritoneal (`/rads/#pci`; `/pi-qual/` redireciona para `/rads/#piqual`) |
| `/consensos/` | Consensos e diretrizes recentes por categoria. Dados em `consensos/consensos.json`; para acrescentar, rode `python3 consensos/adicionar.py novos.json` (valida campos, ignora duplicatas pela URL/DOI e ordena). Só dados da referência, nunca de pacientes. Resumo expandido (abre ao clicar no card): `consensos/resumos.json`, com a chave igual ao `id` do consenso; só a partir do texto completo lido, nunca só do abstract |
| `/torax-ia/` | Treino de radiografia de tórax com IA: DICOM lido e analisado no navegador, sem envio da imagem. A IA só aparece depois da leitura humana, e o registro só sai após a validação. Modelo `modelo/torax.onnx` (TorchXRayVision, CC BY 4.0, pesos em 16 bits); nódulo e massa ficam de fora de propósito |

Sites estáticos, sem build. Para adicionar uma ferramenta, crie uma pasta com `index.html` e um cartão na página inicial.

> Uso educacional e de apoio. Não substitui o julgamento clínico nem os protocolos da instituição.
