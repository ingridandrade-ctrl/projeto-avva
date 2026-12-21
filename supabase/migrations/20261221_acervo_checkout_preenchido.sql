-- O evento do webhook que marcava "checkout_carregou" nunca foi o checkout abrindo: a Cakto só avisa
-- depois que a pessoa digitou nome e e-mail (abandono, Pix gerado ou compra). Passa a se chamar
-- checkout_preenchido, no banco e na Meta (PreencheuCheckout). O clique em comprar da página vira
-- o InitiateCheckout, que é o exemplo da própria Meta pra esse evento.
update acervo_eventos set tipo = 'checkout_preenchido' where tipo = 'checkout_carregou';
update acervo_eventos_robos set tipo = 'checkout_preenchido' where tipo = 'checkout_carregou';
