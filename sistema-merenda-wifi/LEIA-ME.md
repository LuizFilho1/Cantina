# Sistema de Merenda Escolar — versão sem Bluetooth (Wi-Fi local)

Esta é a versão do sistema que substitui o Bluetooth por conexão via **Wi-Fi
local da escola**, sem internet, sem nuvem, sem servidor externo — conforme
você pediu.

## Por que existe um "servidor"

Uma página web (o navegador do celular/tablet) não consegue esperar
conexões chegando — só consegue se conectar a algo que já está esperando.
Sem Bluetooth, a única forma real de dois navegadores conversarem em tempo
real pela rede é ter uma coisinha na rede local esperando por eles.

Por isso este pacote inclui `server/relay-server.js`: um servidor **minúsculo**
que só existe para repassar mensagens entre a Recepção e a Cozinha. Ele:

- roda inteiramente dentro da rede Wi-Fi da escola, sem internet;
- não guarda merenda nem estatística — quem guarda isso é sempre o
  dispositivo da Cozinha, localmente, como antes;
- não é um serviço de nuvem, não é Firebase, não é hospedado por ninguém de
  fora da escola.

Ele precisa ficar ligado em algum computador/mini-PC/Raspberry Pi da rede
local enquanto a merenda estiver sendo servida (ou, se o tablet da Cozinha
tiver Termux + Node.js, pode até rodar nele mesmo).

## Como colocar para rodar

1. Em um computador (ou dispositivo com Node.js) ligado na **mesma rede
   Wi-Fi** da escola:
   ```
   cd server
   npm install
   npm start
   ```
2. O terminal mostra um endereço, por exemplo:
   ```
   192.168.0.42:8080
   ```
3. Nos dois tablets/celulares (Recepção e Cozinha), na tela inicial do app,
   digite:
   - **Endereço do servidor**: o mesmo endereço mostrado no passo 2;
   - **Código de pareamento**: qualquer texto curto, igual nos dois
     dispositivos (ex.: `cozinha1`) — é o que garante que a Recepção fale
     com a Cozinha certa, caso haja mais de um par usando o mesmo servidor.
4. Confirme o papel de cada dispositivo normalmente.

A partir daí o funcionamento é idêntico ao especificado originalmente:
POUCO/MÉDIO/MUITO, bloqueio de botões, PRONTO, reconexão manual,
estatísticas, limpeza de 30 dias — só o meio de transporte mudou.

## O que mudou em relação à versão Bluetooth

- `js/bluetooth.js` e `js/local-test-transport.js` foram removidos.
- Novo `js/wifi-transport.js`: mesma interface (conectar, desconectar,
  reconectar, enviar escolha, receber escolha, receber PRONTO), agora sobre
  WebSocket.
- Novo `server/relay-server.js` + `server/package.json`: o servidor local
  descrito acima.
- Tela inicial ganhou dois campos (endereço do servidor e código de
  pareamento) no lugar da opção de Bluetooth/modo de teste.
- Todo o resto do sistema (armazenamento, telas, regras de negócio,
  estatísticas, design) é o mesmo da versão anterior.

## Estrutura

```
sistema-merenda-wifi/
├── index.html
├── manifest.json
├── service-worker.js
├── css/style.css
├── js/
│   ├── app.js
│   ├── storage.js
│   ├── wifi-transport.js     conexão via WebSocket ao servidor local
│   ├── reception.js
│   ├── kitchen.js
│   └── statistics.js
└── server/
    ├── relay-server.js       servidor local de retransmissão (Node.js)
    └── package.json
```
