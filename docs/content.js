// Tous les contenus des jeux. Pour en ajouter, il suffit d'allonger les listes.

// [question, bonne réponse, trois mauvaises réponses]
const QUIZ_TOUS = [
  ["Quelle est la capitale de l'Australie ?", 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
  ['Combien de cœurs possède une pieuvre ?', '3', '1', '2', '8'],
  ['Quelle planète est la plus grande du système solaire ?', 'Jupiter', 'Saturne', 'Neptune', 'La Terre'],
  ['Qui a peint « La Joconde » ?', 'Léonard de Vinci', 'Michel-Ange', 'Raphaël', 'Botticelli'],
  ['Combien de touches compte un piano classique ?', '88', '76', '92', '100'],
  ['Quel est le plus long fleuve de France ?', 'La Loire', 'La Seine', 'Le Rhône', 'La Garonne'],
  ["En quelle année l'homme a-t-il marché sur la Lune pour la première fois ?", '1969', '1959', '1972', '1965'],
  ['Quel ingrédient principal trouve-t-on dans le houmous ?', 'Le pois chiche', 'La lentille', "L'aubergine", 'La fève'],
  ["Quel animal est l'emblème du WWF ?", 'Le panda géant', 'Le tigre', 'Le koala', "L'ours polaire"],
  ['Combien de joueurs une équipe de handball aligne-t-elle sur le terrain ?', '7', '6', '5', '11'],
  ['Dans quel pays se trouve le Machu Picchu ?', 'Le Pérou', 'Le Chili', 'La Bolivie', 'Le Mexique'],
  ['Quel est le symbole chimique de l’or ?', 'Au', 'Or', 'Ag', 'Go'],
  ['Qui a écrit « Les Misérables » ?', 'Victor Hugo', 'Émile Zola', 'Honoré de Balzac', 'Gustave Flaubert'],
  ['Quel est le plus petit pays du monde ?', 'Le Vatican', 'Monaco', 'Saint-Marin', 'Le Liechtenstein'],
  ['Comment appelle-t-on le petit du sanglier ?', 'Le marcassin', 'Le faon', 'Le levraut', 'Le porcelet'],
  ['Combien y a-t-il de cases sur un échiquier ?', '64', '49', '81', '100'],
  ['Quel gaz les plantes absorbent-elles pour la photosynthèse ?', 'Le dioxyde de carbone', "L'azote", "L'hélium", 'Le méthane'],
  ['Dans « Astérix », comment s’appelle le barde ?', 'Assurancetourix', 'Panoramix', 'Abraracourcix', 'Agecanonix'],
  ['Quelle est la monnaie du Japon ?', 'Le yen', 'Le yuan', 'Le won', 'Le baht'],
  ["Quel est l'os le plus long du corps humain ?", 'Le fémur', 'Le tibia', "L'humérus", 'Le radius'],
  ['Quel océan borde la côte ouest des États-Unis ?', 'Le Pacifique', "L'Atlantique", "L'Arctique", "L'océan Indien"],
  ['De quel pays la feta est-elle originaire ?', 'La Grèce', "L'Italie", 'La Turquie', 'Le Portugal'],
  ['Quel animal terrestre est le plus rapide ?', 'Le guépard', 'Le lion', "L'antilope", 'Le cheval'],
  ['Combien de cordes a un violon ?', '4', '5', '6', '3'],
  ['Dans quelle ville se trouve la Sagrada Família ?', 'Barcelone', 'Madrid', 'Séville', 'Lisbonne'],
  ["Comment s'appelle le bonhomme de neige de « La Reine des neiges » ?", 'Olaf', 'Sven', 'Kristoff', 'Hans'],
  ['Quel roi de France était surnommé le Roi-Soleil ?', 'Louis XIV', 'Louis XVI', 'François Ier', 'Henri IV'],
  ['Quel est le plus grand mammifère du monde ?', 'La baleine bleue', "L'éléphant d'Afrique", 'Le cachalot', 'La girafe'],
  ['Combien de couleurs compte-t-on traditionnellement dans un arc-en-ciel ?', '7', '5', '6', '9'],
  ['Quel pays a offert la statue de la Liberté aux États-Unis ?', 'La France', "L'Angleterre", "L'Espagne", "L'Italie"],
  ['Quel fruit sec trouve-t-on dans la pâte à tartiner Nutella ?', 'La noisette', "L'amande", 'La noix', 'La cacahuète'],
  ['Combien de temps la Terre met-elle pour tourner autour du Soleil ?', 'Environ 365 jours', 'Environ 24 heures', 'Environ 28 jours', 'Environ 500 jours'],
  ['Quel est le plus haut sommet du monde ?', "L'Everest", 'Le K2', 'Le Mont-Blanc', 'Le Kilimandjaro'],
  ["Quelle fée accompagne Peter Pan ?", 'Clochette', 'Mélusine', 'Morgane', 'Viviane'],
  ['Quelle ville a accueilli les Jeux olympiques d’été de 2016 ?', 'Rio de Janeiro', 'Londres', 'Pékin', 'Tokyo'],
  ['Combien de pattes a une araignée ?', '8', '6', '10', '12'],
  ['Quelle est la capitale du Canada ?', 'Ottawa', 'Toronto', 'Montréal', 'Vancouver'],
  ["Qui a composé « La Flûte enchantée » ?", 'Mozart', 'Beethoven', 'Bach', 'Vivaldi'],
  ['Dans quelle région mange-t-on traditionnellement le kouign-amann ?', 'La Bretagne', "L'Alsace", 'La Provence', 'Le Pays basque'],
  ['Quel métal est liquide à température ambiante ?', 'Le mercure', 'Le plomb', "L'étain", 'Le zinc'],
  ['Combien de dents possède en général un adulte, sagesse comprise ?', '32', '28', '30', '36'],
  ['Quel est le prénom du sorcier Potter ?', 'Harry', 'Ron', 'Neville', 'Cedric'],
  ['Quelle mer sépare l’Europe de l’Afrique ?', 'La Méditerranée', 'La mer Rouge', 'La mer Noire', 'La mer du Nord'],
  ["Avec quoi fait-on traditionnellement le guacamole ?", "L'avocat", 'Le concombre', 'Le brocoli', 'Le petit pois'],
  ['Quel instrument mesure la température ?', 'Le thermomètre', 'Le baromètre', "L'hygromètre", "L'anémomètre"],
  ['Quel est le pays d’origine du sushi ?', 'Le Japon', 'La Chine', 'La Corée du Sud', 'La Thaïlande'],
  ['Qui est la compagne de Mickey ?', 'Minnie', 'Daisy', 'Clarabelle', 'Marie'],
  ['En quelle année a été prise la Bastille ?', '1789', '1799', '1776', '1815'],
  ['Comment appelle-t-on un groupe de loups ?', 'Une meute', 'Un troupeau', 'Une harde', 'Un essaim'],
  ['Combien de minutes dure un match de football, hors arrêts et prolongations ?', '90', '80', '60', '100'],
  ['Quelle planète est surnommée la planète rouge ?', 'Mars', 'Vénus', 'Mercure', 'Jupiter'],
  ["Que collectionne un philatéliste ?", 'Les timbres', 'Les pièces', 'Les papillons', 'Les cartes postales'],
  ['Quel est le plus grand désert chaud du monde ?', 'Le Sahara', 'Le Kalahari', 'Le désert de Gobi', "L'Atacama"],
  ['Quelle est la capitale du Portugal ?', 'Lisbonne', 'Porto', 'Faro', 'Braga'],
  ['Quel oiseau ne vole pas ?', "L'autruche", "L'albatros", 'La mouette', 'Le flamant rose'],
  ['Dans quel sport utilise-t-on un volant ?', 'Le badminton', 'Le squash', 'Le tennis de table', 'La pelote basque'],
];

const DESSIN_TOUS = `chat|parapluie|girafe|pizza|vélo|sapin|fantôme|château|dinosaure|guitare|hélicoptère|escargot|fusée|pirate|licorne|cactus|pingouin|bonhomme de neige|crocodile|tour Eiffel|champignon|lunettes|robot|sirène|volcan|arc-en-ciel|brosse à dents|éléphant|camping|montgolfière|baleine|sorcière|crêpe|tortue|aspirateur|bateau|papillon|hamburger|tracteur|château de sable|araignée|vampire|glace|coccinelle|phare|cochon|ciseaux|momie|trampoline|skateboard|moustache|serpent|tondeuse|île déserte|clown|abeille|valise|épouvantail|kangourou|requin|piano|bougie|échelle|poubelle|couronne|balançoire|poulpe|réveil|igloo|barbecue|toilettes|dragon|train|avocat|croissant|feu d'artifice|chaussette|dentiste|canard|mariage|pêcheur|fourmi|cerf-volant|télévision|horloge|moulin|ananas|astronaute|chauve-souris|toboggan|baguette|flamant rose|cascade|père Noël|lampe|manchot|renard|taupe`.split('|');

// Mots rares et leur vraie définition
const BLUFF_TOUS = [
  ['Nycthémère', "Durée de vingt-quatre heures comprenant un jour et une nuit"],
  ['Coquecigrue', 'Propos absurde ou créature imaginaire et burlesque'],
  ['Vexillologie', 'Étude des drapeaux'],
  ['Tyrosémiophile', "Collectionneur d'étiquettes de fromage"],
  ['Glabelle', 'Espace situé entre les deux sourcils'],
  ['Philtrum', 'Petit sillon entre le nez et la lèvre supérieure'],
  ['Palinodie', 'Changement complet d’opinion, rétractation'],
  ['Sycophante', 'Délateur, dénonciateur'],
  ['Nidoreux', "Qui a une odeur d'œuf pourri"],
  ['Ultracrépidarianisme', "Fait de donner son avis sur ce qu'on ne connaît pas"],
  ['Lallation', 'Babillage du bébé avant qu’il parle'],
  ['Rémige', "Grande plume de l'aile d'un oiseau"],
  ['Pétrichor', 'Odeur de la terre après la pluie'],
  ['Borborygme', 'Gargouillis du ventre'],
  ['Butyreux', "Qui a l'aspect ou la nature du beurre"],
  ['Thaumaturge', 'Personne qui fait des miracles'],
  ['Hallux', 'Gros orteil'],
  ['Escogriffe', "Homme grand et d'allure dégingandée"],
  ['Brimborion', 'Petit objet sans valeur'],
  ['Pandiculation', "Action de s'étirer en bâillant"],
  ['Sigillographie', 'Étude des sceaux'],
  ['Barguigner', 'Hésiter, avoir du mal à se décider'],
  ['Cacochyme', 'De santé fragile et déficiente'],
  ['Chafouin', "Qui a un air rusé et sournois"],
  ['Esperluette', 'Nom du signe « & »'],
];

const VOTE_TOUS = `arriverait en retard à son propre mariage|survivrait le plus longtemps sur une île déserte|mangerait le dernier morceau de gâteau sans rien dire|pourrait devenir célèbre du jour au lendemain|parlerait aux animaux en pensant qu'ils répondent|s'endormirait au milieu d'un film|gagnerait une émission de cuisine|se perdrait avec un GPS|négocierait le prix d'une baguette|pleurerait devant un dessin animé|oublierait où est garée la voiture|ferait le tour du monde sans prévenir|rirait au pire moment|adopterait dix chats|tiendrait le moins longtemps sans téléphone|serait le pire espion|gagnerait un concours de karaoké|tricherait à un jeu de société|garderait un secret toute sa vie|dépenserait un gros lot en une semaine|se ferait élire maire du village|serait encore sur la piste de danse à 5 h du matin|crierait en voyant une araignée|raconterait la même histoire pour la dixième fois|réussirait à brûler des pâtes|partirait en vacances avec trois valises de trop|répondrait « j'arrive » en étant encore sous la douche|écrirait un roman à succès|deviendrait ami avec un inconnu en cinq minutes|résoudrait une enquête policière avant tout le monde|achèterait un objet totalement inutile|se lèverait à 6 h un dimanche par plaisir|réparerait n'importe quoi avec du ruban adhésif|gagnerait une course en sac|ferait la meilleure imitation|abandonnerait ses bonnes résolutions le 2 janvier`.split('|');

const MIME_TOUS = `faire du ski|passer l'aspirateur|un gorille|se brosser les dents|un chef d'orchestre|changer une couche|une poule|jouer au tennis|marcher sur la Lune|un robot|faire des crêpes|un pêcheur|prendre un selfie|un vampire|conduire un bus|avoir un coup de soleil|un kangourou|faire de l'escalade|un magicien|manger des spaghettis|rater son train|un serveur|dompter un lion|jouer du violon|une statue|déballer un cadeau|un surfeur|chercher ses clés|un bébé|faire du yoga|un pingouin|gonfler un ballon|un cow-boy|peindre un mur|être coincé dans un ascenseur|un coiffeur|traire une vache|monter une tente|un toréador|un chat qui se lave|faire la vaisselle|boire un café brûlant|un gardien de but|un fantôme|ouvrir une huître|faire du cheval|un DJ|marcher dans le noir|un moustique|promener un chien|monter un meuble en kit|un zombie|sauter en parachute|un crabe|éternuer|faire un discours|tirer à l'arc|un dentiste|manger un citron|un hélicoptère|danser le rock|un boxeur|rater un gâteau|jouer aux échecs|un singe|faire de la plongée|un photographe|porter un carton trop lourd|un escargot|souffler ses bougies|chercher du réseau|un pirate|planter un arbre|un roi|faire de la luge|un perroquet|marcher sur une brique de jeu|un policier qui fait la circulation|tricoter`.split('|');

const IMPOSTEUR_TOUS = `plage|cinéma|hôpital|école|supermarché|avion|mariage|camping|zoo|piscine|bibliothèque|restaurant|cirque|château|gare|marché de Noël|boulangerie|ferme|musée|salle de sport|raclette|croissant|pizza|chocolat|barbecue|anniversaire|football|ski|guitare|vélo|réveil|téléphone|parapluie|canapé|dentiste|coiffeur|pompier|père Noël|chat|éléphant`.split('|');

/* ---------- Contenus réservés aux enfants (8–16 ans) ---------- */
const QUIZ_ENFANTS = [
  ['Combien de côtés a un hexagone ?', '6', '5', '7', '8'],
  ['Quel animal fabrique le miel ?', "L'abeille", 'La guêpe', 'Le papillon', 'La fourmi'],
  ['Combien font 7 × 8 ?', '56', '54', '63', '48'],
  ['De quelle couleur est Bob l’éponge ?', 'Jaune', 'Orange', 'Rose', 'Vert'],
  ['Quel Pokémon est la mascotte de la série ?', 'Pikachu', 'Salamèche', 'Bulbizarre', 'Évoli'],
  ['Dans « Minecraft », quelle créature explose près du joueur ?', 'Le creeper', 'Le zombie', 'Le squelette', 'Le villageois'],
  ['Comment s’appelle le frère de Mario ?', 'Luigi', 'Wario', 'Toad', 'Yoshi'],
  ['Quel animal dort la tête en bas ?', 'La chauve-souris', 'Le hibou', "L'écureuil", 'Le hérisson'],
  ['Quelle est la capitale de l’Italie ?', 'Rome', 'Milan', 'Venise', 'Naples'],
  ['Combien de joueurs une équipe de football aligne-t-elle ?', '11', '9', '10', '12'],
  ['Dans quelle école Harry Potter étudie-t-il ?', 'Poudlard', 'Beauxbâtons', 'Durmstrang', 'Narnia'],
  ['Quel est le plus gros animal terrestre ?', "L'éléphant", "L'hippopotame", 'Le rhinocéros', 'La girafe'],
  ['Quel est le plus grand continent ?', "L'Asie", "L'Afrique", "L'Europe", "L'Amérique du Nord"],
  ['Que devient la chenille ?', 'Un papillon', 'Une abeille', 'Une coccinelle', 'Un ver'],
  ['Comment s’appelle le poisson bleu qui oublie tout dans « Le Monde de Nemo » ?', 'Dory', 'Marin', 'Bulle', 'Polochon'],
  ['Quelle étoile éclaire la Terre le jour ?', 'Le Soleil', "L'étoile polaire", 'Sirius', 'Vénus'],
  ['Quel légume fait pleurer quand on le coupe ?', "L'oignon", 'La carotte', 'Le poireau', 'La courgette'],
  ['Combien de minutes y a-t-il dans deux heures ?', '120', '100', '90', '200'],
];

const VOTE_ENFANTS = `oublierait son cartable le jour de la rentrée|mangerait des frites à tous les repas|gagnerait un championnat de jeux vidéo|rirait au milieu d'une photo de classe|adopterait un dragon|se cacherait le mieux à cache-cache|inventerait une excuse géniale pour un devoir oublié|passerait la journée en pyjama|ferait le plus gros château de sable|parlerait en dormant|deviendrait super-héros|mangerait un insecte pour gagner un pari|serait directeur de l'école un jour|perdrait une chaussure en courant|finirait un paquet de bonbons en deux minutes|trouverait un trésor|ferait une blague au professeur|dresserait un pingouin|oublierait de se brosser les dents|serait youtubeur|aurait peur dans une maison hantée|ferait la meilleure grimace|partirait vivre sur Mars|tomberait dans la piscine tout habillé`.split('|');

const BLUFF_ENFANTS = [
  ['Axolotl', 'Animal aquatique qui peut faire repousser ses pattes'],
  ['Okapi', 'Cousin de la girafe aux pattes rayées'],
  ['Quokka', "Petit marsupial d'Australie qui semble sourire"],
  ['Carabistouille', 'Petit mensonge pour rire'],
  ['Galimatias', 'Discours confus auquel on ne comprend rien'],
  ['Hurluberlu', 'Personne farfelue et étourdie'],
  ['Tarabiscoté', 'Beaucoup trop compliqué'],
  ['Saperlipopette', 'Juron rigolo et démodé'],
  ['Farfadet', 'Lutin malicieux'],
  ['Tintinnabuler', 'Sonner comme une petite clochette'],
  ['Ornithorynque', 'Mammifère à bec qui pond des œufs'],
  ['Clepsydre', "Horloge qui fonctionne avec de l'eau"],
];

/* ---------- Contenus réservés aux adultes ---------- */
const QUIZ_ADULTES = [
  ['Qui a réalisé « Pulp Fiction » ?', 'Quentin Tarantino', 'Martin Scorsese', 'David Fincher', 'Joel Coen'],
  ['Quel cépage compose un blanc de blancs champenois classique ?', 'Le chardonnay', 'Le pinot noir', 'Le merlot', 'Le sauvignon'],
  ['En quelle année le mur de Berlin est-il tombé ?', '1989', '1987', '1991', '1985'],
  ["Quel alcool sert de base au mojito ?", 'Le rhum', 'La vodka', 'Le gin', 'La tequila'],
  ['Qui a écrit « L’Étranger » ?', 'Albert Camus', 'Jean-Paul Sartre', 'Boris Vian', 'André Gide'],
  ['Qui était président de la République française avant François Mitterrand ?', "Valéry Giscard d'Estaing", 'Georges Pompidou', 'Jacques Chirac', 'Charles de Gaulle'],
  ['Quelle est la capitale de la Nouvelle-Zélande ?', 'Wellington', 'Auckland', 'Christchurch', 'Dunedin'],
  ['Dans « Friends », quel est le métier de Ross ?', 'Paléontologue', 'Cuisinier', 'Acteur', 'Dentiste'],
  ['Quel groupe chante « Bohemian Rhapsody » ?', 'Queen', 'The Beatles', 'Pink Floyd', 'ABBA'],
  ['Quel fromage bleu est affiné dans les caves du Combalou ?', 'Le roquefort', 'Le gorgonzola', 'Le bleu de Bresse', 'Le stilton'],
  ['En quelle année les pièces et billets en euros sont-ils arrivés dans nos poches ?', '2002', '1999', '2000', '2004'],
  ['Quel cocktail mélange prosecco, Aperol et eau gazeuse ?', 'Le spritz', 'Le bellini', 'Le negroni', 'Le cosmopolitan'],
];
const VOTE_ADULTES = `enverrait un message à son ex à 3 h du matin|se réveillerait sans se souvenir du nouvel an|flirterait pour éviter une amende|quitterait son travail sur un coup de tête|stalkerait quelqu'un jusqu'en 2012 sur les réseaux|enverrait un message sur la mauvaise conversation|dirait « un dernier verre » cinq fois|se marierait à Las Vegas|mettrait « urgent » sur un mail qui ne l'est pas|ferait semblant d'être malade pour éviter un dîner|finirait la soirée sur une table|aurait un compte secret sur les réseaux|critiquerait le vin sans rien y connaître|dormirait pendant une visioconférence|dirait du mal du cadeau devant la personne qui l'a offert|irait en boîte à 70 ans|ferait une crise pour une place de parking|donnerait un faux prénom en soirée`.split('|');
const DESSIN_ADULTES = `gueule de bois|réunion de travail|embouteillage|coup de foudre|impôts|belle-mère|insomnie|divorce|régime|crise de la quarantaine|télétravail|karaoké|enterrement de vie de garçon|jet lag|tire-bouchon|lundi matin|déménagement|contrôle technique|spritz|grève|entretien d'embauche|sieste|tatouage|sauna|procrastination|paparazzi`.split('|');
const MIME_ADULTES = `avoir la gueule de bois|remplir sa déclaration d'impôts|une visioconférence qui bugue|un premier rendez-vous raté|goûter un grand vin|assembler une poussette|un contrôle d'alcoolémie|danser en boîte à 50 ans|négocier une augmentation|essayer un jean trop petit|retenir un fou rire à un enterrement|un accouchement|parler à son GPS|ouvrir une bouteille de champagne|faire semblant de travailler|une belle-mère qui inspecte la cuisine`.split('|');
const IMPOSTEUR_ADULTES = `boîte de nuit|bureau|banque|casino|open space|spa|tribunal|notaire|salle d'attente|vernissage|dégustation de vin|agence immobilière|divorce|crémaillère`.split('|');

export const LEVELS = { enfants: '8–16 ans', tous: 'Tous ensemble', adultes: 'Adultes' };
const mix = (own, common) => [...own, ...common];
export const CONTENT = {
  quiz: { enfants: QUIZ_ENFANTS, tous: [...QUIZ_ENFANTS.slice(0, 12), ...QUIZ_TOUS], adultes: mix(QUIZ_ADULTES, QUIZ_TOUS) },
  dessin: { enfants: DESSIN_TOUS, tous: DESSIN_TOUS, adultes: mix(DESSIN_ADULTES, DESSIN_TOUS) },
  bluff: { enfants: BLUFF_ENFANTS, tous: [...BLUFF_ENFANTS, ...BLUFF_TOUS], adultes: BLUFF_TOUS },
  vote: { enfants: VOTE_ENFANTS, tous: VOTE_TOUS, adultes: VOTE_ADULTES },
  imposteur: { enfants: IMPOSTEUR_TOUS, tous: IMPOSTEUR_TOUS, adultes: mix(IMPOSTEUR_ADULTES, IMPOSTEUR_TOUS) },
  mime: { enfants: MIME_TOUS, tous: MIME_TOUS, adultes: mix(MIME_ADULTES, MIME_TOUS) },
};

/* Blind test : airs du domaine public, joués par le téléphone.
   Note + durée en temps. Minuscule = octave au-dessus, virgule = octave en dessous. [titre, tempo, notes] */
const AIRS = [
  ['Au clair de la lune', 130, 'C C C D E2 D2 C E D D C4'],
  ['Frère Jacques', 130, 'C D E C C D E C E F G2 E F G2 G.5 A.5 G.5 F.5 E C'],
  ['Vive le vent', 180, 'E E E2 E E E2 E G C1.5 D.5 E4 F F F1.5 F.5 F E E E.5 E.5 E D D E D2 G2'],
  ['Joyeux anniversaire', 120, 'G,.75 G,.25 A, G, C B,2 G,.75 G,.25 A, G, D C2'],
  ["L'Hymne à la joie", 130, 'E E F G G F E D C C D E E1.5 D.5 D2'],
  ["Sur le pont d'Avignon", 140, 'C C C2 D D D2 E F G C B, C D G,'],
  ['Ah ! vous dirai-je, maman', 120, 'C C G G A A G2 F F E E D D C2'],
  ['La Marseillaise', 110, 'D.25 D.75 D.25 G G A A d1.5 B.5 G.75 G.25 B.75 G.25 E c2 A.75 F#.25 G2'],
  ['Douce nuit', 110, 'G1.5 A.5 G E3 G1.5 A.5 G E3 d2 d B3 c2 c G3'],
  ['Mon beau sapin', 110, 'C F.75 F.25 F1.5 G.5 A.75 A.25 A1.5 A.5 G.5 A.5 Bb E G F'],
  ['La Lettre à Élise', 140, 'e.5 d#.5 e.5 d#.5 e.5 B.5 d.5 c.5 A1.5 C.5 E.5 A.5 B1.5 E.5 G#.5 B.5 c1.5'],
  ['La 5e symphonie de Beethoven', 150, 'G.5 G.5 G.5 Eb3 F.5 F.5 F.5 D3'],
  ['Oh When the Saints', 170, 'C E F G4 C E F G4 C E F G2 E2 C2 E2 D4'],
  ['La Cucaracha', 170, 'C.5 C.5 C.5 F1.5 A C.5 C.5 C.5 F1.5 A1.5 F F.5 E.5 E.5 D.5 D.5 C2'],
  ["Ce n'est qu'un au revoir", 120, 'C F1.5 F.5 F A G1.5 F.5 G A F1.5 F.5 A c d3'],
  ['Alouette, gentille alouette', 140, 'F1.5 G.5 A A G.5 F.5 G.5 A.5 F C'],
  ['Le Printemps de Vivaldi', 110, 'C E E E D.5 C.5 G3 G.5 F.5 E E E D.5 C.5 G3'],
  ['Toréador (Carmen)', 110, 'c d.75 c.25 A A A.75 G.25 A.75 Bb.25 A2'],
  ['Le French cancan', 180, 'C2 D.5 F.5 E.5 D.5 G G G.5 A.5 E.5 F.5 D D D.5 F.5 E.5 D.5 C.5 c.5 B.5 A.5 G.5 F.5 E.5 D.5'],
  ['La musique de Tetris', 150, 'e B.5 c.5 d c.5 B.5 A A.5 c.5 e d.5 c.5 B1.5 c.5 d e c A A2'],
  ["Dans l'antre du roi de la montagne", 130, 'A,.5 B,.5 C.5 D.5 E.5 C.5 E D#.5 B,.5 D# D.5 Bb,.5 D'],
  ['Petite musique de nuit', 130, 'G1.5 D.5 G1.5 D.5 G.5 D.5 G.5 B.5 d2 c1.5 A.5 c1.5 A.5 c.5 A.5 F#.5 A.5 D2'],
];
CONTENT.blind = { enfants: AIRS, tous: AIRS, adultes: AIRS };
