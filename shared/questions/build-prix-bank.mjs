// Générateur du Juste Prix — objectif : 200+ articles, TOUS avec une image.
//   node shared/questions/prix.js
//
// - STATIC : articles déjà imagés (génération précédente, catalogue local du jeu,
//   URLs Wikimedia vérifiées). Jamais cherchés à nouveau.
// - CATALOG : nouveaux articles → recherche d'image sur Wikimedia Commons
//   (API avec retries, puis secours via la page MediaSearch).
// Sortie : shared/questions/prix-data.js (seuls les articles avec image).
import fs from 'node:fs';

const item = (id, kind, name, price, minGuess, maxGuess, step, note, photo, source, extra = {}) => ({
  id, kind, name, price, minGuess, maxGuess, step, note, photo, source, sourceName: 'Wikimedia Commons', ...extra,
});
const key = (id, kind, name, price, minGuess, maxGuess, step, note, photoKey, source) => ({
  id, kind, name, price, minGuess, maxGuess, step, note, photoKey, source, sourceName: 'Wikimedia Commons',
});

// ---------------------------------------------------------------- STATIC
const STATIC = [
  // -- Génération précédente (37 articles, images déjà trouvées) --
  item('fiat-500', 'véhicule', 'Fiat 500 hybride neuve', 17500, 10000, 26000, 250, 'Tarif catalogue citadine.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Fiat_500_C%2C_Bj._1949%2C_Armaturenbrett_%282007-07-08%29.jpg/1280px-Fiat_500_C%2C_Bj._1949%2C_Armaturenbrett_%282007-07-08%29.jpg', 'https://commons.wikimedia.org/wiki/File:Fiat_500_C,_Bj._1949,_Armaturenbrett_(2007-07-08).jpg'),
  item('citroen-ami', 'véhicule', 'Citroën Ami neuve (sans permis)', 7990, 4000, 13000, 100, 'Quadricycle électrique.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/Opel_Rocks-e_1X7A6035.jpg/1280px-Opel_Rocks-e_1X7A6035.jpg', 'https://commons.wikimedia.org/wiki/File:Opel_Rocks-e_1X7A6035.jpg'),
  item('porsche-911', 'véhicule', 'Porsche 911 Carrera neuve', 132000, 80000, 200000, 1000, 'Prix de base hors options.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Porsche_992_Carrera_S_coupe_IMG_5832.jpg/1280px-Porsche_992_Carrera_S_coupe_IMG_5832.jpg', 'https://commons.wikimedia.org/wiki/File:Porsche_992_Carrera_S_coupe_IMG_5832.jpg'),
  item('yamaha-mt07', 'véhicule', 'Moto Yamaha MT-07 neuve', 7999, 5000, 12000, 100, 'Roadster permis A2.', 'https://upload.wikimedia.org/wikipedia/commons/2/22/Yamaha_MT-07.jpg', 'https://commons.wikimedia.org/wiki/File:Yamaha_MT-07.jpg'),
  item('brompton', 'véhicule', 'Vélo pliant Brompton C Line', 1650, 800, 2800, 50, 'Fabriqué à Londres.', 'https://upload.wikimedia.org/wikipedia/commons/3/37/Brompton_folding_bicycle_four-part_diagram.png', 'https://commons.wikimedia.org/wiki/File:Brompton_folding_bicycle_four-part_diagram.png'),
  item('macbook-air', 'objet', 'MacBook Air 13 pouces (puce M3)', 1299, 800, 2000, 25, 'Configuration de base 256 Go.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9f/M2_Macbook_Air_Starlight_model.jpg/1280px-M2_Macbook_Air_Starlight_model.jpg', 'https://commons.wikimedia.org/wiki/File:M2_Macbook_Air_Starlight_model.jpg'),
  item('ipad-pro', 'objet', 'iPad Pro 11 pouces', 1219, 700, 1800, 25, 'Tarif Apple Store.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/IPad_and_iPad_Pro.jpg/1280px-IPad_and_iPad_Pro.jpg', 'https://commons.wikimedia.org/wiki/File:IPad_and_iPad_Pro.jpg'),
  item('steam-deck', 'console', 'Console portable Steam Deck OLED (512 Go)', 569, 300, 850, 10, 'Prix officiel Valve.', 'https://upload.wikimedia.org/wikipedia/commons/5/59/KDE_Plasma_5.23_on_Steam_Deck_Desktop_screenshot.png', 'https://commons.wikimedia.org/wiki/File:KDE_Plasma_5.23_on_Steam_Deck_Desktop_screenshot.png'),
  item('gopro-hero', 'objet', 'Caméra d’action GoPro HERO12 Black', 400, 200, 650, 10, 'Prix conseillé.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Cyclisme_%26_GoPro_-_GoPro_Hero_4_%2803%29.JPG/1280px-Cyclisme_%26_GoPro_-_GoPro_Hero_4_%2803%29.JPG', 'https://commons.wikimedia.org/wiki/File:Cyclisme_%26_GoPro_-_GoPro_Hero_4_(03).JPG'),
  item('kindle', 'objet', 'Liseuse Amazon Kindle Paperwhite', 170, 80, 300, 5, 'Version sans publicité.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Kindle-Reader_Lithium-Polymer-Battery-01.jpg/1280px-Kindle-Reader_Lithium-Polymer-Battery-01.jpg', 'https://commons.wikimedia.org/wiki/File:Kindle-Reader_Lithium-Polymer-Battery-01.jpg'),
  item('polaroid', 'objet', 'Appareil photo instantané Polaroid Now', 130, 60, 250, 5, 'Hors pack de films.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f8/Polaroid_EE_66.jpg/1280px-Polaroid_EE_66.jpg', 'https://commons.wikimedia.org/wiki/File:Polaroid_EE_66.jpg'),
  item('raspberry-pi', 'objet', 'Nano-ordinateur Raspberry Pi 5 (8 Go)', 95, 40, 180, 5, 'Carte nue sans boîtier.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Raspberry_Pi_2_Model_B_v1.1_top_new_%28bg_cut_out%29.jpg/1280px-Raspberry_Pi_2_Model_B_v1.1_top_new_%28bg_cut_out%29.jpg', 'https://commons.wikimedia.org/wiki/File:Raspberry_Pi_2_Model_B_v1.1_top_new_(bg_cut_out).jpg'),
  item('kitchenaid', 'objet', 'Robot pâtissier KitchenAid Artisan', 550, 250, 900, 10, 'Bol inox 4,8 L.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/KitchenAid_Stand_Mixer.jpg/1280px-KitchenAid_Stand_Mixer.jpg', 'https://commons.wikimedia.org/wiki/File:KitchenAid_Stand_Mixer.jpg'),
  item('nespresso', 'objet', 'Machine à café Nespresso Vertuo', 150, 60, 280, 5, 'Prix moyen en magasin.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Machine_Nespresso_professionnelle_-6.JPG/1280px-Machine_Nespresso_professionnelle_-6.JPG', 'https://commons.wikimedia.org/wiki/File:Machine_Nespresso_professionnelle_-6.JPG'),
  item('cocotte-staub', 'objet', 'Cocotte en fonte Staub / Le Creuset (24 cm)', 290, 120, 480, 10, 'Fonte émaillée.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Lecreuset_lamama-enzomari.JPG/1280px-Lecreuset_lamama-enzomari.JPG', 'https://commons.wikimedia.org/wiki/File:Lecreuset_lamama-enzomari.JPG'),
  item('weber-bbq', 'objet', 'Barbecue à charbon Weber Original Kettle 57 cm', 250, 100, 450, 10, 'Modèle emblématique.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/Weber_1951_Kettle_Replica.jpg/1280px-Weber_1951_Kettle_Replica.jpg', 'https://commons.wikimedia.org/wiki/File:Weber_1951_Kettle_Replica.jpg'),
  item('robot-aspirateur', 'objet', 'Aspirateur robot iRobot Roomba', 350, 150, 700, 10, 'Modèle milieu de gamme.', 'https://upload.wikimedia.org/wikipedia/commons/f/f5/Roomba_original.jpg', 'https://commons.wikimedia.org/wiki/File:Roomba_original.jpg'),
  item('fauteuil-eames', 'objet', 'Fauteuil Eames Lounge Chair & Ottoman (neuf)', 7800, 3000, 12000, 200, 'Édition officielle Vitra.', 'https://upload.wikimedia.org/wikipedia/commons/e/e3/Eameslounch.jpg', 'https://commons.wikimedia.org/wiki/File:Eameslounch.jpg'),
  item('lampe-anglepoise', 'objet', 'Lampe de bureau articulée Anglepoise', 240, 90, 450, 10, 'Design britannique.', 'https://upload.wikimedia.org/wikipedia/commons/2/2b/Anglepoise_in_garden.jpg', 'https://commons.wikimedia.org/wiki/File:Anglepoise_in_garden.jpg'),
  item('rolex-submariner', 'objet', 'Montre Rolex Submariner Date neuve', 10550, 5000, 18000, 250, 'Prix catalogue acier Oystersteel.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Rolex_Submariner_Professional.JPG/1280px-Rolex_Submariner_Professional.JPG', 'https://commons.wikimedia.org/wiki/File:Rolex_Submariner_Professional.JPG'),
  item('casio-f91w', 'objet', 'Montre Casio F-91W classique', 20, 8, 50, 1, 'Icône rétro des années 90.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Casio_F-91W_5051.jpg/1280px-Casio_F-91W_5051.jpg', 'https://commons.wikimedia.org/wiki/File:Casio_F-91W_5051.jpg'),
  item('ray-ban-wayfarer', 'objet', 'Lunettes de soleil Ray-Ban Original Wayfarer', 165, 80, 280, 5, 'Prix public conseillé.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Ray-Ban_Classic_Wayfarer_RB5121_47-22.jpg/1280px-Ray-Ban_Classic_Wayfarer_RB5121_47-22.jpg', 'https://commons.wikimedia.org/wiki/File:Ray-Ban_Classic_Wayfarer_RB5121_47-22.jpg'),
  item('levis-501', 'objet', 'Jean Levi’s 501 Original (neuf)', 110, 50, 190, 5, 'Tarif boutique officielle.', 'https://upload.wikimedia.org/wikipedia/commons/6/62/Photo_%C3%A9tiquette_Levi%27s_501.jpg', 'https://commons.wikimedia.org/wiki/File:Photo_%C3%A9tiquette_Levi%27s_501.jpg'),
  item('converse-chuck', 'objet', 'Baskets Converse Chuck Taylor All Star hautes', 75, 35, 130, 5, 'Modèle toile classique.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Converse_All_Star_low_top_red.jpg/1280px-Converse_All_Star_low_top_red.jpg', 'https://commons.wikimedia.org/wiki/File:Converse_All_Star_low_top_red.jpg'),
  item('valise-rimowa', 'objet', 'Valise cabine Rimowa Original Aluminium', 1200, 500, 2000, 25, 'Bagage cabine de luxe.', 'https://upload.wikimedia.org/wikipedia/commons/c/ce/RIMOWA_Photo.jpg', 'https://commons.wikimedia.org/wiki/File:RIMOWA_Photo.jpg'),
  item('couteau-opinel', 'objet', 'Couteau pliant Opinel N°08 (manche hêtre)', 13, 5, 30, 1, 'Fabriqué en Savoie.', 'https://upload.wikimedia.org/wikipedia/commons/e/e1/Opinel-Rohbau.jpg', 'https://commons.wikimedia.org/wiki/File:Opinel-Rohbau.jpg'),
  item('piano-steinway', 'objet', 'Piano à queue Steinway & Sons Model D neuf', 210000, 100000, 300000, 5000, 'Piano de concert 274 cm.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/Teresa_Carre%C3%B1o_at_the_piano.jpg/1280px-Teresa_Carre%C3%B1o_at_the_piano.jpg', 'https://commons.wikimedia.org/wiki/File:Teresa_Carre%C3%B1o_at_the_piano.jpg'),
  item('table-ping-pong', 'objet', 'Table de ping-pong extérieure Cornilleau', 550, 250, 1000, 10, 'Plateau résine.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/Mesa_de_ping_pong%2C_Riesstr.%2C_M%C3%BAnich%2C_Alemania_2012-04-28%2C_DD_01.JPG/1280px-Mesa_de_ping_pong%2C_Riesstr.%2C_M%C3%BAnich%2C_Alemania_2012-04-28%2C_DD_01.JPG', 'https://commons.wikimedia.org/wiki/File:Mesa_de_ping_pong,_Riesstr.,_M%C3%BAnich,_Alemania_2012-04-28,_DD_01.JPG'),
  item('ballon-coupe-monde', 'objet', 'Ballon de football officiel Adidas (match pro)', 150, 60, 250, 5, 'Version officielle compétition.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/56/Euro_Cup_2008_Final_Vienna.JPG/1280px-Euro_Cup_2008_Final_Vienna.JPG', 'https://commons.wikimedia.org/wiki/File:Euro_Cup_2008_Final_Vienna.JPG'),
  item('raquette-babolat', 'objet', 'Raquette de tennis Babolat Pure Aero (adulte)', 260, 120, 400, 10, 'Cadre non cordé.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e7/Babolat_tennis_racket.jpg/1280px-Babolat_tennis_racket.jpg', 'https://commons.wikimedia.org/wiki/File:Babolat_tennis_racket.jpg'),
  item('skate-complet', 'objet', 'Skateboard complet (marque spécialisée)', 110, 50, 200, 5, 'Plateau érable + trucks.', 'https://upload.wikimedia.org/wikipedia/commons/9/9a/Skateboard-example.jpg', 'https://commons.wikimedia.org/wiki/File:Skateboard-example.jpg'),
  item('monopoly', 'objet', 'Jeu de société Monopoly Classique', 30, 12, 60, 2, 'Prix en magasin de jouets.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Monopoly_board_on_white_bg.jpg/1280px-Monopoly_board_on_white_bg.jpg', 'https://commons.wikimedia.org/wiki/File:Monopoly_board_on_white_bg.jpg'),
  item('nutella-1kg', 'conso', 'Pot de Nutella format familial (1 kg)', 6.5, 3, 14, 0.5, 'Prix moyen en hypermarché.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Nutella_ak.jpg/1280px-Nutella_ak.jpg', 'https://commons.wikimedia.org/wiki/File:Nutella_ak.jpg'),
  item('champagne-dom-perignon', 'conso', 'Bouteille de Champagne Dom Pérignon Vintage', 240, 100, 450, 10, 'Millésime standard 75 cl.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Several_bottles_of_Dom_Perignon.jpg/1280px-Several_bottles_of_Dom_Perignon.jpg', 'https://commons.wikimedia.org/wiki/File:Several_bottles_of_Dom_Perignon.jpg'),
  item('camembert', 'conso', 'Camembert de Normandie AOP au lait cru (250 g)', 3.5, 1.5, 8, 0.2, 'Prix moyen en rayon frais.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Camembert_cheese_box.jpg/1280px-Camembert_cheese_box.jpg', 'https://commons.wikimedia.org/wiki/File:Camembert_cheese_box.jpg'),
  item('huile-olive', 'conso', 'Bouteille d’huile d’olive vierge extra (1 L)', 12, 5, 25, 0.5, 'Prix moyen en grande surface.', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Olive_oil_from_Oneglia.jpg/1280px-Olive_oil_from_Oneglia.jpg', 'https://commons.wikimedia.org/wiki/File:Olive_oil_from_Oneglia.jpg'),
  item('croissant', 'conso', 'Croissant au beurre en boulangerie', 1.35, 0.5, 3, 0.05, 'Tarif moyen constaté.', 'https://upload.wikimedia.org/wikipedia/commons/3/32/Croissant.jpg', 'https://commons.wikimedia.org/wiki/File:Croissant.jpg'),

  // -- Ancienne banque vérifiée (19 articles) --
  item('clio-4-rs', 'véhicule', 'Renault Clio 4 RS (2016, ~100 000 km)', 14500, 8000, 25000, 100, 'Cote occasion 2026 : 12 000 à 17 500 € (L’Argus / La Centrale).', 'https://upload.wikimedia.org/wikipedia/commons/2/2a/Geneva_MotorShow_2013_-_Renault_Clio_RS.jpg', 'https://commons.wikimedia.org/wiki/File:Geneva_MotorShow_2013_-_Renault_Clio_RS.jpg'),
  item('tesla-model-3', 'véhicule', 'Tesla Model 3 neuve (Propulsion)', 39990, 30000, 55000, 500, 'Prix catalogue 2025.', 'https://upload.wikimedia.org/wikipedia/commons/8/86/Tesla_Model_3_%282023%29_IMG_9488_%28cropped%29.jpg', 'https://commons.wikimedia.org/wiki/File:Tesla_Model_3_(2023)_IMG_9488_(cropped).jpg'),
  item('dacia-sandero', 'véhicule', 'Dacia Sandero neuve (finition Essential)', 11990, 8000, 18000, 100, 'Prix catalogue 2025.', 'https://upload.wikimedia.org/wikipedia/commons/d/db/Dacia_Sandero_III_1X7A0329.jpg', 'https://commons.wikimedia.org/wiki/File:Dacia_Sandero_III_1X7A0329.jpg'),
  item('nintendo-switch', 'console', 'Nintendo Switch (modèle OLED, neuve)', 350, 150, 500, 5, 'Prix conseillé 2025.', 'https://upload.wikimedia.org/wikipedia/commons/7/76/Nintendo-Switch-Console-Docked-wJoyConRB.jpg', 'https://commons.wikimedia.org/wiki/File:Nintendo-Switch-Console-Docked-wJoyConRB.jpg'),
  item('playstation-5', 'console', 'PlayStation 5 (édition standard)', 550, 300, 800, 10, 'Prix conseillé 2025.', 'https://upload.wikimedia.org/wikipedia/commons/0/00/PlayStation_5_and_DualSense.jpg', 'https://commons.wikimedia.org/wiki/File:PlayStation_5_and_DualSense.jpg'),
  item('iphone-15-pro', 'objet', 'iPhone 15 Pro (256 Go)', 1150, 700, 1600, 25, 'Prix public constaté.', 'https://upload.wikimedia.org/wikipedia/commons/1/19/Apple_iPhone_15_Pro.jpg', 'https://commons.wikimedia.org/wiki/File:Apple_iPhone_15_Pro.jpg'),
  item('apple-watch', 'objet', 'Apple Watch Series 7 (boîtier aluminium)', 400, 200, 700, 10, 'Prix de lancement en France.', 'https://upload.wikimedia.org/wikipedia/commons/8/8d/Apple_Watch_Series_7%3B_January_2022_%2801%29.jpg', 'https://commons.wikimedia.org/wiki/File:Apple_Watch_Series_7;_January_2022_(01).jpg'),
  item('airpods-pro', 'objet', 'AirPods Pro (2e génération)', 250, 150, 350, 5, 'Prix public constaté.', 'https://upload.wikimedia.org/wikipedia/commons/2/2f/AirPods_Pro_%282nd_generation%29.jpg', 'https://commons.wikimedia.org/wiki/File:AirPods_Pro_(2nd_generation).jpg'),
  item('tv-oled', 'objet', 'Téléviseur OLED Samsung 55 pouces', 1300, 700, 2500, 25, 'Prix constaté en grande distribution.', 'https://upload.wikimedia.org/wikipedia/commons/d/d0/Samsung_OLED_TV.jpg', 'https://commons.wikimedia.org/wiki/File:Samsung_OLED_TV.jpg'),
  item('lave-linge', 'objet', 'Lave-linge frontal 8 kg (grande marque)', 500, 250, 900, 10, 'Milieu de gamme en grande distribution.', 'https://upload.wikimedia.org/wikipedia/commons/a/a7/Front_Load_Washing_Machine.jpg', 'https://commons.wikimedia.org/wiki/File:Front_Load_Washing_Machine.jpg'),
  item('cafetiere-senseo', 'objet', 'Cafetière Senseo Latte Select', 70, 30, 130, 5, 'Prix constaté en grande distribution.', 'https://upload.wikimedia.org/wikipedia/commons/1/11/Philips_Senseo_Latte_Select.jpg', 'https://commons.wikimedia.org/wiki/File:Philips_Senseo_Latte_Select.jpg'),
  item('bouilloire', 'objet', 'Bouilloire électrique en inox', 40, 15, 80, 2, 'Entrée de gamme en grande distribution.', 'https://upload.wikimedia.org/wikipedia/commons/5/59/HK_goods_made_in_China_%E5%B0%8F%E7%B1%B3_Xiaomi_%E9%9B%BB%E7%86%B1%E6%B0%B4%E7%93%B6_Mi_electric_product_white_%E6%B0%B4%E7%85%B2_Kettle_June_2021_SS2_06.jpg', 'https://commons.wikimedia.org/wiki/File:HK_goods_made_in_China_%E5%B0%8F%E7%B1%B3_Xiaomi_%E9%9B%BB%E7%86%B1%E6%B0%B4%E7%93%B6_Mi_electric_product_white_%E6%B0%B4%E7%85%B2_Kettle_June_2021_SS2_06.jpg'),
  item('air-force-1', 'objet', 'Nike Air Force 1 blanches (neuves)', 120, 60, 200, 5, 'Prix conseillé de la paire classique.', 'https://upload.wikimedia.org/wikipedia/commons/7/7e/Nike_air_Force_1_white_on_white.jpg', 'https://commons.wikimedia.org/wiki/File:Nike_air_Force_1_white_on_white.jpg'),
  item('sac-a-dos', 'objet', 'Sac à dos scolaire (marque grand public)', 35, 15, 80, 2, 'Milieu de gamme en grande surface.', 'https://upload.wikimedia.org/wikipedia/commons/2/2c/School_bag_backpack.jpg', 'https://commons.wikimedia.org/wiki/File:School_bag_backpack.jpg'),
  item('trottinette', 'véhicule', 'Trottinette électrique Xiaomi M365', 450, 250, 800, 10, 'Prix neuf constaté.', 'https://upload.wikimedia.org/wikipedia/commons/0/04/Xiaomi_M365_Pro_2.jpg', 'https://commons.wikimedia.org/wiki/File:Xiaomi_M365_Pro_2.jpg'),
  item('velo-course', 'véhicule', 'Vélo de course route (milieu de gamme)', 1500, 600, 3500, 50, 'Gamme aluminium/carbone.', 'https://upload.wikimedia.org/wikipedia/commons/3/31/CH.ZH.Affoltern-am-Albis_2024-03-30_road-bike-racing.jpg', 'https://commons.wikimedia.org/wiki/File:CH.ZH.Affoltern-am-Albis_2024-03-30_road-bike-racing.jpg'),
  item('dr-martens', 'objet', 'Bottines Dr. Martens 1460 en cuir', 200, 100, 320, 5, 'Modèle 8 œillets.', 'https://upload.wikimedia.org/wikipedia/commons/b/bf/Dr_martens_steel_toe_boots.jpg', 'https://commons.wikimedia.org/wiki/File:Dr_martens_steel_toe_boots.jpg'),
  item('rubiks-cube', 'objet', 'Rubik’s Cube 3x3 officiel', 15, 5, 35, 1, 'Version originale.', 'https://upload.wikimedia.org/wikipedia/commons/b/bb/Rubiks_cube_by_keqs.jpg', 'https://commons.wikimedia.org/wiki/File:Rubiks_cube_by_keqs.jpg'),

  // -- Catalogue local du jeu (clés d'images déjà en local) --
  key('nes-occasion', 'console', 'Nintendo NES d’occasion (avec manette)', 70, 30, 150, 5, 'Prix constaté en revente.', 'nes', 'https://commons.wikimedia.org/wiki/File:NES-Console-Set.jpg'),
  key('game-boy', 'console', 'Game Boy d’origine d’occasion', 90, 40, 180, 5, 'Cote collectionneur.', 'game-boy', 'https://commons.wikimedia.org/wiki/File:Game-Boy-Original.jpg'),
  key('gamecube', 'console', 'Nintendo GameCube d’occasion', 80, 40, 160, 5, 'Prix constaté en revente.', 'gamecube', 'https://commons.wikimedia.org/wiki/File:GameCube-Set.jpg'),
  key('billet-louvre', 'conso', 'Billet adulte musée du Louvre', 22, 10, 35, 1, 'Tarif plein 2025.', 'monalisa', 'https://www.louvre.fr/'),
  key('billet-tour-eiffel', 'conso', 'Billet tour Eiffel (sommet, adulte)', 35, 15, 60, 1, 'Tarif plein.', 'tour-eiffel', 'https://www.toureiffel.paris/'),
  key('billet-colisee', 'conso', 'Billet d’entrée Colisée (adulte)', 18, 8, 35, 1, 'Tarif plein.', 'colisee', 'https://colosseo.it/'),
  key('billet-taj-mahal', 'conso', 'Billet Taj Mahal (tarif étranger)', 13, 5, 25, 0.5, 'Env. 1100 roupies.', 'taj-mahal', 'https://www.tajmahal.gov.in/'),
  key('poster-grande-vague', 'objet', 'Reproduction La Grande Vague (60×90)', 15, 5, 40, 1, 'Affiche papier.', 'grande-vague', 'https://commons.wikimedia.org/wiki/File:Great_Wave_off_Kanagawa_restored.jpg'),
  key('peluche-grumpy', 'objet', 'Peluche Grumpy Cat', 15, 5, 35, 1, 'Format 20 cm.', 'grumpy-cat', 'https://commons.wikimedia.org/wiki/File:Grumpy_Cat_meme_example.jpg'),
  key('peluche-doge', 'objet', 'Peluche Doge', 20, 8, 40, 1, 'Format 25 cm.', 'doge', 'https://commons.wikimedia.org/wiki/File:Doge_meme_example.jpg'),
  key('peluche-nyan', 'objet', 'Peluche Nyan Cat', 18, 8, 40, 1, 'Format 20 cm.', 'nyan-cat', 'https://www.youtube.com/watch?v=2yJgwwDcgV8'),
  key('peluche-keyboard', 'objet', 'Peluche Keyboard Cat', 18, 8, 40, 1, 'Format 20 cm.', 'keyboard-cat', 'https://www.youtube.com/watch?v=J---aiyznGQ'),
  key('figurine-vador', 'objet', 'Figurine Dark Vador 30 cm', 25, 10, 60, 2, 'Figurine de collection.', 'dark-vador', 'https://commons.wikimedia.org/wiki/File:Darth_Vader_cosplay.JPG'),
  key('baguette-potter', 'objet', 'Baguette Harry Potter (réplique officielle)', 35, 15, 60, 2, 'Réplique en résine.', 'harry-potter', 'https://commons.wikimedia.org/wiki/File:Viaduc_de_Glenfinnan.jpg'),
  key('dvd-nosferatu', 'objet', 'Coffret Nosferatu restauré (Blu-ray)', 20, 8, 40, 1, 'Édition restaurée.', 'nosferatu', 'https://commons.wikimedia.org/wiki/File:Nosferatu.jpg'),
  key('coffret-chaplin', 'objet', 'Coffret Charlie Chaplin (12 films Blu-ray)', 30, 12, 60, 2, 'Coffret intégral.', 'charlie-chaplin', 'https://commons.wikimedia.org/wiki/File:CC_The_Kid_1921.jpg'),
  key('jeu-pokemon', 'console', 'Cartouche Pokémon Rouge (Game Boy, occasion)', 40, 15, 90, 2, 'Cote collectionneur.', 'game-boy', 'https://commons.wikimedia.org/wiki/File:Game-Boy-Original.jpg'),
  key('manette-gamecube', 'console', 'Manette GameCube (occasion)', 30, 12, 60, 2, 'Manette officielle.', 'gamecube', 'https://commons.wikimedia.org/wiki/File:GameCube-Set.jpg'),
  key('affiche-joconde', 'objet', 'Affiche La Joconde (50×70 encadrée)', 12, 4, 30, 1, 'Affiche papier.', 'monalisa', 'https://commons.wikimedia.org/wiki/File:Mona_Lisa.jpg'),
  key('maillot-lebron', 'objet', 'Maillot NBA LeBron James (officiel)', 110, 50, 180, 5, 'Maillot officiel NBA.', 'lebron', 'https://commons.wikimedia.org/wiki/File:LeBron_James_dunks.jpg'),
  key('pointes-bolt', 'objet', 'Paire de pointes Puma Usain Bolt', 100, 40, 180, 5, 'Pointes d’athlétisme.', 'usain-bolt', 'https://commons.wikimedia.org/wiki/File:Usain_Bolt_2012_Olympics_1_cropped.jpg'),
  key('chocolat-mrbeast', 'conso', 'Barre chocolatée Feastables MrBeast', 5, 2, 12, 0.5, 'Chocolat au lait.', 'mrbeast', 'https://commons.wikimedia.org/wiki/File:MrBeast_2023.jpg'),
  key('box-mark-rober', 'objet', 'Box CrunchLabs Mark Rober (mensuelle)', 30, 15, 60, 2, 'Abonnement mensuel.', 'mark-rober', 'https://commons.wikimedia.org/wiki/File:Mark_Rober_September_2024.jpg'),
  key('maillot-kcorp', 'objet', 'Maillot esport Karmine Corp', 70, 30, 120, 5, 'Édition 2025.', 'kameto', 'https://commons.wikimedia.org/wiki/File:Kameto_ZERL.jpg'),
  key('maillot-gm', 'objet', 'Maillot esport Gentle Mates', 75, 30, 120, 5, 'Édition 2025.', 'gotaga', 'https://commons.wikimedia.org/wiki/File:Gotaga_2026.jpg'),
  key('livre-inoxtag', 'objet', 'Livre Kaizen (Inoxtag)', 20, 8, 40, 1, 'Édition broché.', 'inoxtag', 'https://commons.wikimedia.org/wiki/File:Inoxtag.png'),
  key('livre-cyprien', 'objet', 'Roman Cyprien (dernier tome)', 15, 6, 30, 1, 'Édition broché.', 'cyprien', 'https://commons.wikimedia.org/wiki/File:Cyprien_en_2022.jpg'),
  key('dvd-jdg', 'objet', 'Coffret Joueur du Grenier (saison complète)', 25, 10, 50, 2, 'Coffret collector.', 'joueur-du-grenier', 'https://commons.wikimedia.org/wiki/File:Joueur_du_Grenier.jpg'),
  key('casque-ninja', 'objet', 'Casque gaming Red Bull (édition Ninja)', 80, 30, 150, 5, 'Casque filaire.', 'ninja', 'https://commons.wikimedia.org/wiki/File:Ninja2019screenshot.jpg'),
  key('tapis-pokimane', 'objet', 'Tapis de souris Pokimane XXL', 30, 12, 60, 2, 'Tapis 90×40.', 'pokimane', 'https://commons.wikimedia.org/wiki/File:Pokimane_at_Twitchcon_Berlin_2019.png'),
  key('tshirt-zerator', 'objet', 'T-shirt ZEvent', 25, 10, 50, 2, 'Édition caritative.', 'zerator', 'https://commons.wikimedia.org/wiki/File:ZeratoR_et_le_m%C3%A9gaphone_-_ZEVENT_2026_par_Micka%C3%ABl_Schauli.jpg'),
  key('hoodie-ludwig', 'objet', 'Hoodie Ludwig (merch officiel)', 60, 25, 100, 5, 'Taille unique.', 'ludwig', 'https://commons.wikimedia.org/wiki/File:Ludwig_2021.jpg'),
  key('vinyle-rickroll', 'objet', 'Vinyle Rick Astley (Never Gonna Give You Up)', 25, 10, 50, 2, 'Réédition 33 tours.', 'rickroll', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
  key('poster-st', 'objet', 'Poster Stranger Things', 12, 4, 30, 1, 'Affiche papier.', 'stranger-things', 'https://www.netflix.com/'),
  key('replique-hoverboard', 'objet', 'Réplique hoverboard Retour vers le futur II', 150, 60, 300, 10, 'Réplique décorative.', 'retour-vers-le-futur-2', 'https://commons.wikimedia.org/wiki/File:Prop_Department_-_Back_To_The_Future_Hoverboard_(2561987496).jpg'),
  key('tshirt-meatzoo', 'objet', 'T-shirt souvenir « Me at the zoo »', 20, 8, 40, 1, 'T-shirt coton.', 'me-at-the-zoo', 'https://www.youtube.com/watch?v=jNQXAC9IVRw'),
  key('seau-icebucket', 'objet', 'Seau Ice Bucket Challenge (officiel ALS)', 10, 3, 25, 1, 'Seau en plastique.', 'ice-bucket-geste', 'https://commons.wikimedia.org/'),
  key('cd-gangnam', 'objet', 'Album PSY (Gangnam Style)', 12, 5, 25, 1, 'Album CD.', 'gangnam-style', 'https://www.youtube.com/watch?v=9bZkp7q19f0'),
  key('figurine-coffin', 'objet', 'Figurine porteurs Coffin Dance', 25, 10, 50, 2, 'Figurine humoristique.', 'coffin-dance', 'https://www.youtube.com/watch?v=EroOICwfD3g'),
  key('pilules-matrix', 'objet', 'Réplique pilules Matrix', 15, 6, 30, 1, 'Boîte de deux pilules.', 'matrix-pilules', 'https://commons.wikimedia.org/'),
  key('raquette-competition', 'objet', 'Raquette de tennis de compétition', 230, 100, 400, 10, 'Cadre graphite.', 'nadal', 'https://commons.wikimedia.org/wiki/File:Nadal_2017.jpg'),
  key('safari-guepards', 'conso', 'Safari photo (demi-journée, guépards)', 80, 30, 150, 5, 'Avec guide.', 'guepard', 'https://commons.wikimedia.org/wiki/File:Cheetah_Kruger.jpg'),
  key('billet-zoo', 'conso', 'Billet de zoo (adulte)', 30, 12, 60, 2, 'Plein tarif.', 'panda-geant', 'https://commons.wikimedia.org/wiki/File:Grosser_Panda.JPG'),
  key('safari-elephants', 'conso', 'Safari éléphants (journée avec guide)', 120, 50, 250, 5, 'Parc naturel.', 'elephant', 'https://commons.wikimedia.org/wiki/File:African_bush_elephant_(Loxodonta_africana)_with_calf_Serengeti.jpg'),
  key('peluche-panda-roux', 'objet', 'Peluche panda roux', 25, 10, 50, 2, 'Format 25 cm.', 'panda-roux', 'https://commons.wikimedia.org/wiki/File:Red_Panda_(24986761703).jpg'),
  key('coffret-lune', 'objet', 'Coffret Le Voyage dans la Lune (Blu-ray)', 20, 8, 40, 1, 'Édition restaurée.', 'voyage-dans-la-lune', 'https://commons.wikimedia.org/wiki/File:Trip-to-moon-1902.jpg'),
  key('coffret-keaton', 'objet', 'Coffret Buster Keaton (Blu-ray)', 25, 10, 50, 2, 'Films restaurés.', 'le-mecano-de-la-general', 'https://commons.wikimedia.org/wiki/File:Buster_Keaton_drives_a_two-man,_railroad_handcar_in_The_General.jpg'),
  key('coffret-zombies', 'objet', 'Coffret La Nuit des morts-vivants (Blu-ray)', 15, 6, 30, 1, 'Édition collector.', 'nuit-des-morts-vivants', 'https://commons.wikimedia.org/wiki/File:Duane_Jones_as_Ben_in_Night_of_the_Living_Dead_bw.jpg'),
  key('manga-squeezie', 'objet', 'Manga Squeezie (tome 1)', 12, 5, 25, 1, 'Édition broché.', 'squeezie', 'https://commons.wikimedia.org/wiki/File:Squeezie.png'),
  key('drapeau-olympique', 'objet', 'Drapeau olympique officiel', 25, 10, 50, 2, 'Format 90×150.', 'anneaux-olympiques', 'https://commons.wikimedia.org/wiki/File:Olympic_rings.png'),
];

// ---------------------------------------------------------------- CATALOG (recherche d'image)
const CATALOG = [
  { id: 'renault-twingo', kind: 'véhicule', name: 'Renault Twingo d’occasion (2018)', query: 'Renault Twingo III', price: 9000, minGuess: 5000, maxGuess: 14000, step: 100, note: 'Cote occasion citadine.' },
  { id: 'vw-golf', kind: 'véhicule', name: 'Volkswagen Golf neuve', query: 'Volkswagen Golf 8', price: 32000, minGuess: 22000, maxGuess: 45000, step: 500, note: 'Prix catalogue.' },
  { id: 'bmw-serie3', kind: 'véhicule', name: 'BMW Série 3 neuve', query: 'BMW 3 Series G20', price: 48000, minGuess: 30000, maxGuess: 65000, step: 1000, note: 'Prix catalogue.' },
  { id: 'tesla-model-y', kind: 'véhicule', name: 'Tesla Model Y neuve', query: 'Tesla Model Y', price: 42000, minGuess: 30000, maxGuess: 60000, step: 1000, note: 'Prix catalogue 2025.' },
  { id: 'vespa', kind: 'véhicule', name: 'Scooter Vespa Primavera', query: 'Vespa Primavera scooter', price: 4500, minGuess: 2500, maxGuess: 7000, step: 100, note: 'Prix conseillé.' },
  { id: 'harley-sportster', kind: 'véhicule', name: 'Moto Harley-Davidson Sportster', query: 'Harley-Davidson Sportster', price: 13000, minGuess: 8000, maxGuess: 20000, step: 250, note: 'Modèle 883.' },
  { id: 'velo-electrique', kind: 'véhicule', name: 'Vélo à assistance électrique de ville', query: 'electric bicycle city', price: 2000, minGuess: 900, maxGuess: 3500, step: 50, note: 'Milieu de gamme.' },
  { id: 'trottinette-segway', kind: 'véhicule', name: 'Trottinette électrique Segway Ninebot', query: 'Segway Ninebot scooter', price: 600, minGuess: 300, maxGuess: 1000, step: 20, note: 'Prix conseillé.' },
  { id: 'pc-gamer', kind: 'objet', name: 'PC portable gamer', query: 'gaming laptop', price: 1200, minGuess: 600, maxGuess: 2200, step: 50, note: 'RTX + 16 Go.' },
  { id: 'ecran-27', kind: 'objet', name: 'Écran PC 27 pouces', query: 'computer monitor 27 inch', price: 250, minGuess: 100, maxGuess: 500, step: 10, note: 'Full HD 144 Hz.' },
  { id: 'clavier-mecanique', kind: 'objet', name: 'Clavier mécanique gamer', query: 'mechanical keyboard', price: 120, minGuess: 50, maxGuess: 220, step: 5, note: 'Switch mécanique.' },
  { id: 'souris-gamer', kind: 'objet', name: 'Souris gaming', query: 'gaming mouse', price: 60, minGuess: 25, maxGuess: 120, step: 2, note: 'Capteur optique.' },
  { id: 'enceinte-bluetooth', kind: 'objet', name: 'Enceinte Bluetooth portable', query: 'portable bluetooth speaker', price: 100, minGuess: 40, maxGuess: 200, step: 5, note: 'Étanche.' },
  { id: 'drone-dji', kind: 'objet', name: 'Drone DJI Mini', query: 'DJI Mini drone', price: 400, minGuess: 200, maxGuess: 800, step: 20, note: 'Moins de 249 g.' },
  { id: 'montre-garmin', kind: 'objet', name: 'Montre GPS Garmin', query: 'Garmin smartwatch', price: 250, minGuess: 120, maxGuess: 450, step: 10, note: 'Montre running.' },
  { id: 'reflex', kind: 'objet', name: 'Appareil photo reflex', query: 'DSLR camera', price: 800, minGuess: 400, maxGuess: 1500, step: 25, note: 'Boîtier + objectif.' },
  { id: 'imprimante', kind: 'objet', name: 'Imprimante multifonction', query: 'multifunction printer', price: 120, minGuess: 50, maxGuess: 250, step: 5, note: 'Jet d’encre Wi-Fi.' },
  { id: 'disque-dur', kind: 'objet', name: 'Disque dur externe 2 To', query: 'external hard drive', price: 80, minGuess: 30, maxGuess: 150, step: 2, note: 'USB 3.' },
  { id: 'webcam', kind: 'objet', name: 'Webcam Full HD', query: 'webcam computer', price: 70, minGuess: 25, maxGuess: 150, step: 2, note: '1080p.' },
  { id: 'micro-studio-usb', kind: 'objet', name: 'Micro de studio USB', query: 'studio microphone', price: 130, minGuess: 60, maxGuess: 250, step: 5, note: 'Micro statique.' },
  { id: 'tablette-samsung', kind: 'objet', name: 'Tablette Samsung Galaxy Tab', query: 'Samsung Galaxy Tab', price: 400, minGuess: 200, maxGuess: 700, step: 10, note: 'Écran 11 pouces.' },
  { id: 'chromebook', kind: 'objet', name: 'Chromebook', query: 'Chromebook laptop', price: 300, minGuess: 150, maxGuess: 550, step: 10, note: 'ChromeOS.' },
  { id: 'retro-mini', kind: 'console', name: 'Console rétro mini (NES Classic)', query: 'NES Classic Mini console', price: 60, minGuess: 25, maxGuess: 120, step: 2, note: '30 jeux inclus.' },
  { id: 'manette-ps5', kind: 'console', name: 'Manette PS5 DualSense', query: 'DualSense controller', price: 75, minGuess: 30, maxGuess: 120, step: 2, note: 'Manette officielle.' },
  { id: 'frigo-combine', kind: 'objet', name: 'Réfrigérateur combiné', query: 'refrigerator freezer', price: 700, minGuess: 350, maxGuess: 1200, step: 25, note: 'Volume 300 L.' },
  { id: 'four-encastrable', kind: 'objet', name: 'Four encastrable', query: 'built-in oven', price: 450, minGuess: 200, maxGuess: 800, step: 10, note: 'Chaleur tournante.' },
  { id: 'micro-ondes', kind: 'objet', name: 'Micro-ondes', query: 'microwave oven', price: 90, minGuess: 40, maxGuess: 180, step: 5, note: '20 L.' },
  { id: 'aspirateur-balai', kind: 'objet', name: 'Aspirateur balai sans fil', query: 'stick vacuum cleaner', price: 250, minGuess: 100, maxGuess: 500, step: 10, note: 'Batterie amovible.' },
  { id: 'robot-cuisine', kind: 'objet', name: 'Robot de cuisine multifonction', query: 'food processor kitchen', price: 500, minGuess: 250, maxGuess: 900, step: 10, note: 'Bols multiples.' },
  { id: 'blender', kind: 'objet', name: 'Blender', query: 'blender kitchen', price: 80, minGuess: 30, maxGuess: 160, step: 2, note: 'Bol en verre.' },
  { id: 'friteuse-air', kind: 'objet', name: 'Friteuse à air chaud', query: 'air fryer', price: 100, minGuess: 40, maxGuess: 200, step: 5, note: 'Capacité 5 L.' },
  { id: 'bialetti', kind: 'objet', name: 'Cafetière italienne Bialetti', query: 'moka pot Bialetti', price: 35, minGuess: 12, maxGuess: 70, step: 1, note: '3 tasses.' },
  { id: 'machine-a-pain', kind: 'objet', name: 'Machine à pain', query: 'bread maker machine', price: 80, minGuess: 35, maxGuess: 160, step: 2, note: 'Programmes auto.' },
  { id: 'table-repas', kind: 'objet', name: 'Table à manger 6 places', query: 'dining table wooden', price: 400, minGuess: 150, maxGuess: 800, step: 10, note: 'Bois massif.' },
  { id: 'chaise-bureau', kind: 'objet', name: 'Chaise de bureau ergonomique', query: 'office chair ergonomic', price: 200, minGuess: 80, maxGuess: 400, step: 10, note: 'Dossier inclinable.' },
  { id: 'matelas', kind: 'objet', name: 'Matelas 140×190', query: 'mattress bed', price: 600, minGuess: 250, maxGuess: 1200, step: 25, note: 'Mousse mémoire.' },
  { id: 'armoire-pax', kind: 'objet', name: 'Armoire IKEA PAX', query: 'IKEA PAX wardrobe', price: 300, minGuess: 120, maxGuess: 600, step: 10, note: 'Portes coulissantes.' },
  { id: 'sac-longchamp', kind: 'objet', name: 'Sac Longchamp Le Pliage', query: 'Longchamp Le Pliage bag', price: 95, minGuess: 40, maxGuess: 180, step: 5, note: 'Toile nylon.' },
  { id: 'montre-seiko', kind: 'objet', name: 'Montre Seiko automatique', query: 'Seiko automatic watch', price: 350, minGuess: 150, maxGuess: 650, step: 10, note: 'Mouvement automatique.' },
  { id: 'jordan', kind: 'objet', name: 'Baskets Air Jordan', query: 'Air Jordan sneakers', price: 200, minGuess: 80, maxGuess: 350, step: 10, note: 'Modèle classique.' },
  { id: 'veste-cuir', kind: 'objet', name: 'Veste en cuir', query: 'leather jacket', price: 250, minGuess: 100, maxGuess: 500, step: 10, note: 'Cuir véritable.' },
  { id: 'casquette-nike', kind: 'objet', name: 'Casquette Nike', query: 'Nike cap baseball', price: 25, minGuess: 10, maxGuess: 50, step: 1, note: 'Modèle classique.' },
  { id: 'parfum-chanel', kind: 'objet', name: 'Parfum Chanel N°5 50 ml', query: 'Chanel No 5 perfume bottle', price: 120, minGuess: 50, maxGuess: 220, step: 5, note: 'Eau de parfum.' },
  { id: 'portefeuille', kind: 'objet', name: 'Portefeuille en cuir', query: 'leather wallet', price: 60, minGuess: 25, maxGuess: 120, step: 2, note: 'Cuir pleine fleur.' },
  { id: 'echarpe-burberry', kind: 'objet', name: 'Écharpe Burberry (cachemire)', query: 'Burberry scarf check', price: 420, minGuess: 200, maxGuess: 700, step: 20, note: 'Laine et cachemire.' },
  { id: 'vtt', kind: 'véhicule', name: 'VTT tout suspendu', query: 'mountain bike full suspension', price: 1200, minGuess: 500, maxGuess: 2500, step: 50, note: 'Cadre aluminium.' },
  { id: 'tapis-course', kind: 'objet', name: 'Tapis de course', query: 'treadmill gym', price: 700, minGuess: 300, maxGuess: 1400, step: 25, note: 'Moteur 2,5 ch.' },
  { id: 'halteres', kind: 'objet', name: 'Kit haltères 20 kg', query: 'dumbbells pair', price: 100, minGuess: 40, maxGuess: 200, step: 5, note: 'Paire réglable.' },
  { id: 'raquette-pingpong', kind: 'objet', name: 'Raquette de ping-pong (paire)', query: 'table tennis racket', price: 30, minGuess: 10, maxGuess: 60, step: 1, note: 'Deux raquettes.' },
  { id: 'ballon-basket', kind: 'objet', name: 'Ballon de basket', query: 'basketball ball', price: 30, minGuess: 12, maxGuess: 60, step: 1, note: 'Taille 7.' },
  { id: 'skate-electrique', kind: 'véhicule', name: 'Skateboard électrique', query: 'electric skateboard', price: 600, minGuess: 300, maxGuess: 1100, step: 25, note: 'Double moteur.' },
  { id: 'casque-velo', kind: 'objet', name: 'Casque de vélo', query: 'bicycle helmet', price: 70, minGuess: 25, maxGuess: 140, step: 2, note: 'Norme CE.' },
  { id: 'skis', kind: 'objet', name: 'Paire de skis', query: 'skis alpine pair', price: 500, minGuess: 200, maxGuess: 900, step: 25, note: 'Sans fixations.' },
  { id: 'raquette-padel', kind: 'objet', name: 'Raquette de padel', query: 'padel racket', price: 90, minGuess: 35, maxGuess: 180, step: 5, note: 'Mousse EVA.' },
  { id: 'tapis-yoga', kind: 'objet', name: 'Tapis de yoga', query: 'yoga mat', price: 30, minGuess: 10, maxGuess: 60, step: 1, note: 'Épaisseur 6 mm.' },
  { id: 'lego-falcon', kind: 'objet', name: 'LEGO Faucon Millenium', query: 'Lego Millennium Falcon', price: 150, minGuess: 60, maxGuess: 300, step: 5, note: 'Boîte 1000 pièces.' },
  { id: 'playmobil', kind: 'objet', name: 'Coffret Playmobil', query: 'Playmobil set', price: 50, minGuess: 20, maxGuess: 100, step: 2, note: 'Boîte classique.' },
  { id: 'poupee-barbie', kind: 'objet', name: 'Poupée Barbie', query: 'Barbie doll', price: 20, minGuess: 8, maxGuess: 40, step: 1, note: 'Modèle classique.' },
  { id: 'puzzle-1000', kind: 'objet', name: 'Puzzle 1000 pièces', query: 'jigsaw puzzle 1000 pieces', price: 15, minGuess: 5, maxGuess: 35, step: 1, note: 'Format 68×48.' },
  { id: 'peluche-ours', kind: 'objet', name: 'Peluche ours géant', query: 'teddy bear plush', price: 35, minGuess: 12, maxGuess: 70, step: 2, note: 'Hauteur 80 cm.' },
  { id: 'guitare-classique', kind: 'objet', name: 'Guitare classique débutant', query: 'classical guitar', price: 150, minGuess: 60, maxGuess: 300, step: 5, note: 'Table épicéa.' },
  { id: 'guitare-electrique', kind: 'objet', name: 'Guitare électrique Stratocaster', query: 'Fender Stratocaster guitar', price: 800, minGuess: 350, maxGuess: 1500, step: 25, note: 'Série Player.' },
  { id: 'ukulele', kind: 'objet', name: 'Ukulélé', query: 'ukulele soprano', price: 60, minGuess: 25, maxGuess: 120, step: 2, note: 'Soprano.' },
  { id: 'clavier-arrangeur', kind: 'objet', name: 'Clavier arrangeur', query: 'digital keyboard piano', price: 300, minGuess: 120, maxGuess: 600, step: 10, note: '61 touches.' },
  { id: 'batterie-electronique', kind: 'objet', name: 'Batterie électronique', query: 'electronic drum kit', price: 500, minGuess: 200, maxGuess: 1000, step: 25, note: 'Pads maillés.' },
  { id: 'violon', kind: 'objet', name: 'Violon d’étude', query: 'violin instrument', price: 250, minGuess: 100, maxGuess: 500, step: 10, note: 'Taille 4/4.' },
  { id: 'saxophone', kind: 'objet', name: 'Saxophone alto', query: 'alto saxophone', price: 900, minGuess: 400, maxGuess: 1800, step: 25, note: 'Laiton.' },
  { id: 'trompette', kind: 'objet', name: 'Trompette', query: 'trumpet instrument', price: 600, minGuess: 250, maxGuess: 1200, step: 25, note: 'Sib.' },
  { id: 'tablette-chocolat', kind: 'conso', name: 'Tablette de chocolat', query: 'chocolate bar', price: 2.5, minGuess: 1, maxGuess: 6, step: 0.1, note: '100 g.' },
  { id: 'cafe-paquet', kind: 'conso', name: 'Paquet de café moulu (250 g)', query: 'ground coffee package', price: 4, minGuess: 1.5, maxGuess: 9, step: 0.2, note: 'Arabica.' },
  { id: 'vin-bordeaux', kind: 'conso', name: 'Bouteille de bordeaux rouge', query: 'red wine bottle glass', price: 12, minGuess: 4, maxGuess: 30, step: 0.5, note: '75 cl.' },
  { id: 'miel-pot', kind: 'conso', name: 'Pot de miel (500 g)', query: 'honey jar', price: 8, minGuess: 3, maxGuess: 18, step: 0.5, note: 'Miel de fleurs.' },
  { id: 'the-boite', kind: 'conso', name: 'Boîte de thé (100 g)', query: 'loose leaf tea', price: 6, minGuess: 2, maxGuess: 15, step: 0.2, note: 'Thé noir.' },
  { id: 'canette-coca', kind: 'conso', name: 'Canette de Coca-Cola (33 cl)', query: 'Coca-Cola can', price: 1, minGuess: 0.3, maxGuess: 3, step: 0.05, note: 'Prix en distributeur.' },
  { id: 'glace-pot', kind: 'conso', name: 'Pot de glace 1 L', query: 'ice cream tub', price: 6, minGuess: 2, maxGuess: 14, step: 0.2, note: 'Vanille.' },
  { id: 'pizza-surgelée', kind: 'conso', name: 'Pizza surgelée', query: 'frozen pizza', price: 4, minGuess: 1.5, maxGuess: 9, step: 0.2, note: 'Format 400 g.' },
  { id: 'baguette', kind: 'conso', name: 'Baguette de pain tradition', query: 'baguette bread', price: 1.2, minGuess: 0.5, maxGuess: 3, step: 0.05, note: 'Prix moyen boulangerie.' },
  { id: 'paquet-chips', kind: 'conso', name: 'Paquet de chips (200 g)', query: 'potato chips bag', price: 2.5, minGuess: 1, maxGuess: 6, step: 0.1, note: 'Nature.' },
  { id: 'bouteille-eau', kind: 'conso', name: 'Bouteille d’eau 1,5 L', query: 'water bottle plastic', price: 0.8, minGuess: 0.2, maxGuess: 2.5, step: 0.05, note: 'Prix en grande surface.' },
  { id: 'kinder-bueno', kind: 'conso', name: 'Kinder Bueno (2 barres)', query: 'Kinder Bueno chocolate', price: 1.2, minGuess: 0.4, maxGuess: 3, step: 0.05, note: 'Paquet de deux.' },
  { id: 'fromage-raclette', kind: 'conso', name: 'Raclette (400 g)', query: 'raclette cheese', price: 8, minGuess: 3, maxGuess: 18, step: 0.5, note: 'Tranches prêtes.' },
  { id: 'saumon-kg', kind: 'conso', name: 'Filet de saumon (le kg)', query: 'salmon fillet raw', price: 25, minGuess: 10, maxGuess: 45, step: 1, note: 'Au rayon poissonnerie.' },
  { id: 'spotify', kind: 'conso', name: 'Abonnement Spotify Premium (mensuel)', query: 'Spotify logo app', price: 11, minGuess: 4, maxGuess: 20, step: 0.5, note: 'Sans publicité.' },
  { id: 'salle-sport', kind: 'conso', name: 'Abonnement salle de sport (mensuel)', query: 'fitness gym interior', price: 35, minGuess: 15, maxGuess: 70, step: 2, note: 'Chaîne nationale.' },
  { id: 'coiffeur', kind: 'conso', name: 'Coupe chez le coiffeur (homme)', query: 'hairdresser scissors', price: 25, minGuess: 10, maxGuess: 50, step: 1, note: 'Prix moyen en ville.' },
  { id: 'plein-essence', kind: 'conso', name: 'Plein d’essence (50 L)', query: 'gas station pump', price: 90, minGuess: 40, maxGuess: 150, step: 2, note: 'SP95-E10.' },
  { id: 'sony-casque', kind: 'objet', name: 'Casque Bluetooth Sony WH-1000XM5', query: 'Sony WH-1000XM5', price: 350, minGuess: 180, maxGuess: 500, step: 10, note: 'Réduction de bruit active.' },
  { id: 'grille-pain-smeg', kind: 'objet', name: 'Grille-pain 2 fentes Smeg années 50', query: 'Smeg toaster', price: 170, minGuess: 70, maxGuess: 300, step: 5, note: 'Design rétro.' },
  { id: 'casque-audio', kind: 'objet', name: 'Casque audio Bluetooth (milieu de gamme)', query: 'wireless headphones', price: 120, minGuess: 50, maxGuess: 250, step: 5, note: 'Réduction de bruit.' },
  { id: 'grille-pain', kind: 'objet', name: 'Grille-pain 2 fentes', query: 'toaster', price: 40, minGuess: 15, maxGuess: 90, step: 2, note: 'Prix en grande surface.' },
  { id: 'sac-a-main', kind: 'objet', name: 'Sac à main en cuir', query: 'leather handbag', price: 80, minGuess: 30, maxGuess: 160, step: 5, note: 'Cuir pleine fleur.' },
  { id: 'fer-a-repasser', kind: 'objet', name: 'Fer à repasser vapeur', query: 'clothes iron', price: 50, minGuess: 20, maxGuess: 110, step: 2, note: 'Semelle céramique.' },
  { id: 'seche-cheveux', kind: 'objet', name: 'Séchoir à cheveux', query: 'hair dryer', price: 45, minGuess: 15, maxGuess: 100, step: 2, note: '2000 W.' },
  { id: 'rasoir-electrique', kind: 'objet', name: 'Rasoir électrique', query: 'electric shaver', price: 90, minGuess: 35, maxGuess: 180, step: 5, note: 'Têtes rotatives.' },
  { id: 'brosse-dents', kind: 'objet', name: 'Brosse à dents électrique', query: 'electric toothbrush', price: 80, minGuess: 30, maxGuess: 160, step: 2, note: 'Recharge USB.' },
  { id: 'balance-cuisine', kind: 'objet', name: 'Balance de cuisine', query: 'kitchen scale', price: 25, minGuess: 8, maxGuess: 50, step: 1, note: 'Précision au gramme.' },
  { id: 'parapluie', kind: 'objet', name: 'Parapluie', query: 'umbrella open', price: 15, minGuess: 5, maxGuess: 35, step: 1, note: 'Antivents.' },
  { id: 'ceinture-cuir', kind: 'objet', name: 'Ceinture en cuir', query: 'leather belt', price: 40, minGuess: 15, maxGuess: 80, step: 2, note: 'Boucle métal.' },
  { id: 'sac-couchage', kind: 'objet', name: 'Sac de couchage', query: 'sleeping bag', price: 60, minGuess: 20, maxGuess: 130, step: 2, note: 'Confort 5 °C.' },
  { id: 'tente-2p', kind: 'objet', name: 'Tente 2 places', query: 'camping tent', price: 150, minGuess: 60, maxGuess: 300, step: 5, note: 'Montage rapide.' },
  { id: 'tondeuse-gazon', kind: 'objet', name: 'Tondeuse à gazon', query: 'lawn mower', price: 200, minGuess: 80, maxGuess: 400, step: 10, note: 'Thermique ou électrique.' },
  { id: 'perceuse', kind: 'objet', name: 'Perceuse sans fil', query: 'cordless drill', price: 120, minGuess: 50, maxGuess: 250, step: 5, note: '18 V avec batterie.' },
  { id: 'caisse-outils', kind: 'objet', name: 'Caisse à outils', query: 'toolbox', price: 80, minGuess: 30, maxGuess: 160, step: 2, note: 'Boîte complète.' },
  { id: 'piscine-hors-sol', kind: 'objet', name: 'Piscine hors sol', query: 'above ground swimming pool', price: 300, minGuess: 120, maxGuess: 600, step: 10, note: 'Diamètre 3 m.' },
  { id: 'trampoline', kind: 'objet', name: 'Trampoline 3 m', query: 'trampoline garden', price: 250, minGuess: 100, maxGuess: 500, step: 10, note: 'Avec filet.' },
  { id: 'lave-vaisselle', kind: 'objet', name: 'Lave-vaisselle', query: 'dishwasher', price: 500, minGuess: 250, maxGuess: 900, step: 10, note: '12 couverts.' },
  { id: 'radiateur-electrique', kind: 'objet', name: 'Radiateur électrique', query: 'electric radiator heater', price: 120, minGuess: 40, maxGuess: 250, step: 5, note: '1500 W.' },
  { id: 'routeur-wifi', kind: 'objet', name: 'Routeur Wi-Fi', query: 'wifi router', price: 90, minGuess: 35, maxGuess: 180, step: 5, note: 'Wi-Fi 6.' },
  { id: 'velo-appartement', kind: 'objet', name: 'Vélo d’appartement', query: 'stationary exercise bike', price: 400, minGuess: 150, maxGuess: 800, step: 10, note: 'Résistance magnétique.' },
  { id: 'rameur', kind: 'objet', name: 'Rameur', query: 'rowing machine fitness', price: 500, minGuess: 200, maxGuess: 1000, step: 25, note: 'Résistance à eau.' },
  { id: 'gants-boxe', kind: 'objet', name: 'Gants de boxe', query: 'boxing gloves', price: 60, minGuess: 20, maxGuess: 130, step: 2, note: 'Paire 12 oz.' },
  { id: 'ballon-rugby', kind: 'objet', name: 'Ballon de rugby', query: 'rugby ball', price: 30, minGuess: 10, maxGuess: 60, step: 1, note: 'Taille 5.' },
  { id: 'imprimante-3d', kind: 'objet', name: 'Imprimante 3D', query: '3d printer', price: 300, minGuess: 120, maxGuess: 600, step: 10, note: 'FDM débutant.' },
  { id: 'platine-vinyle', kind: 'objet', name: 'Platine vinyle', query: 'turntable record player', price: 150, minGuess: 60, maxGuess: 300, step: 5, note: 'Entraînement par courroie.' },
  { id: 'jumelles', kind: 'objet', name: 'Jumelles', query: 'binoculars', price: 100, minGuess: 40, maxGuess: 220, step: 5, note: '10×42.' },
  { id: 'telescope', kind: 'objet', name: 'Télescope', query: 'telescope', price: 200, minGuess: 80, maxGuess: 450, step: 5, note: 'Réfracteur 70 mm.' },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function apiSearch(searchQuery) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(searchQuery + ' filetype:bitmap')}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url&iiurlwidth=1024&format=json&origin=*`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'JustePrixGameBuilder/1.0 (educational trivia; image lookup)' } });
      const text = await res.text();
      if (!text.trim().startsWith('{')) { await sleep(9000 + attempt * 6000); continue; }
      const data = JSON.parse(text);
      const pages = Object.values(data?.query?.pages || {});
      const valid = pages.find((p) => p.imageinfo?.[0]?.thumburl && /\.(jpe?g|png|webp)$/i.test(p.title));
      if (!valid) return null;
      return { photo: valid.imageinfo[0].thumburl, source: `https://commons.wikimedia.org/wiki/${encodeURIComponent(valid.title.replace(/ /g, '_'))}` };
    } catch {
      await sleep(6000 + attempt * 6000);
    }
  }
  return null;
}

async function mediaSearch(searchQuery) {
  try {
    const url = 'https://commons.wikimedia.org/w/index.php?search=' + encodeURIComponent(searchQuery) + '&title=Special:MediaSearch&type=image';
    const res = await fetch(url, { headers: { 'User-Agent': 'JustePrixGameBuilder/1.0 (educational trivia; image lookup)' }, signal: AbortSignal.timeout(25000) });
    const html = await res.text();
    const all = [...html.matchAll(/https?:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[^"&<>]+\.(?:jpg|JPG|jpeg|png)/g)].map((m) => m[0]);
    const unique = [...new Set(all)];
    const direct = unique.filter((u) => !u.includes('/thumb/'));
    const hit = direct.find((u) => !/icon|logo|sign|map|diagram|plan|drawing/i.test(decodeURIComponent(u))) ?? unique.find((u) => !/icon|logo|sign|map|diagram|plan|drawing/i.test(decodeURIComponent(u)));
    if (!hit) return null;
    const sourceName = hit.split('/').pop().split('.')[0];
    return { photo: hit, source: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(sourceName)}` };
  } catch {
    return null;
  }
}

async function main() {
  const found = [];
  const missing = [];
  for (const entry of CATALOG) {
    const { query, ...rest } = entry;
    const img = (await apiSearch(query)) ?? (await mediaSearch(query));
    if (!img) {
      missing.push(entry.name);
      console.warn(`AUCUNE IMAGE : ${entry.name}`);
    } else {
      found.push({ ...rest, ...img, sourceName: 'Wikimedia Commons' });
      console.log(`OK ${entry.id}`);
    }
    await sleep(1600);
  }
  const all = [...STATIC, ...found];
  const ids = new Set();
  const unique = all.filter((entry) => {
    if (ids.has(entry.id)) return false;
    ids.add(entry.id);
    return true;
  });
  const output = `// Généré par node shared/questions/prix.js — ${unique.length} articles, TOUS avec image.\n// source = page Wikimedia Commons de la photo.\nexport const generatedPriceItems = ${JSON.stringify(unique, null, 2)};\n`;
  fs.writeFileSync('shared/questions/prix-data.js', output, 'utf8');
  console.log(`\n${unique.length} articles avec image écrits dans shared/questions/prix-data.js`);
  if (missing.length) console.log(`SANS IMAGE (${missing.length}) :\n- ${missing.join('\n- ')}`);
}

main();
