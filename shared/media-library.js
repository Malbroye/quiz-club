// Catalogue des médias utilisés par les questions.
// Les questions de chaque thème vivent dans shared/questions/themes/, avec leur
// source et leur référence média (clé de ce catalogue ou de shared/questions/images.js).
const commons = 'https://commons.wikimedia.org/wiki/File:'
const moonCredit = { credit: 'Georges Méliès · Domaine public', license: 'https://creativecommons.org/publicdomain/mark/1.0/' }
const moonStill = (number, path) => {
  const name = 'M%C3%A9li%C3%A8s,_viaggio_nella_luna_(1902)_' + number + '.jpg'
  return {
    ...moonCredit, file: 'cinema/voyage-dans-la-lune/voyage-lune-' + number + '.jpg',
    source: commons + name, url: 'https://upload.wikimedia.org/wikipedia/commons/' + path + '/' + name,
    alt: 'Photogramme du Voyage dans la Lune (' + number + ').',
  }
}
const moonStills = [moonStill('01', 'f/f8'), moonStill('02', '9/92'), moonStill('05', '5/51')]

export const mediaImages = {
  doge: {
    type: 'image', stage: 'question',
    url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/be/Doge_meme_example.jpg/330px-Doge_meme_example.jpg',
    file: 'memes/doge/doge.jpg', alt: 'Un chien Shiba Inu entouré de phrases colorées.',
    credit: 'likeaduck · CC BY 2.0',
    source: commons + 'Doge_meme_example.jpg', license: 'https://creativecommons.org/licenses/by/2.0/',
  },
  grumpy: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/1/1c/Grumpy_Cat_meme_example.jpg',
    file: 'memes/grumpy-cat/grumpy-cat.jpg', alt: 'Un chat blanc et brun à la mine renfrognée.',
    credit: 'Gage Skidmore · CC BY-SA 4.0',
    source: commons + 'Grumpy_Cat_meme_example.jpg', license: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  hover: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/4/4b/Prop_Department_-_Back_To_The_Future_Hoverboard_%282561987496%29.jpg',
    file: 'cinema/retour-vers-le-futur-2/hoverboard.jpg', alt: 'Le dessous d’une planche volante de Retour vers le futur II, avec trois tubes à l’arrière.',
    credit: 'Rob Young · CC BY 2.0',
    source: commons + 'Prop_Department_-_Back_To_The_Future_Hoverboard_(2561987496).jpg', license: 'https://creativecommons.org/licenses/by/2.0/',
  },
  moon: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/f/fa/Trip-to-moon-1902.jpg',
    file: 'cinema/voyage-dans-la-lune/voyage-lune.jpg', alt: 'Image historique de la Lune avec un visage et une capsule dans un œil.',
    ...moonCredit, source: commons + 'Trip-to-moon-1902.jpg',
  },
  greatWave: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/d/df/Great_Wave_off_Kanagawa_restored.jpg',
    file: 'culture/hokusai/grande-vague.jpg', alt: 'Estampe japonaise représentant une immense vague menaçant trois embarcations face au mont Fuji.',
    credit: 'Katsushika Hokusai · Domaine public',
    source: commons + 'Great_Wave_off_Kanagawa_restored.jpg', license: 'https://creativecommons.org/publicdomain/mark/1.0/',
  },
  tajMahal: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/c/c6/Le_Taj_Mahal_%28Agra%29_%288521865729%29.jpg',
    file: 'culture/monuments/taj-mahal.jpg', alt: 'Détail de la façade en marbre blanc incrustée de pierres semi-précieuses du Taj Mahal.',
    credit: 'Jean-Pierre Dalbéra · CC BY 2.0',
    source: commons + 'Le_Taj_Mahal_(Agra)_(8521865729).jpg', license: 'https://creativecommons.org/licenses/by/2.0/',
  },
  colosseum: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/7/7a/Colosseum_in_rome.jpg',
    file: 'culture/monuments/colisee.jpg', alt: 'Vue extérieure d’un grand amphithéâtre antique en pierre au crépuscule.',
    credit: 'Silviomerci1971 · CC BY-SA 4.0',
    source: commons + 'Colosseum_in_rome.jpg', license: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  giantPanda: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/0/0f/Grosser_Panda.JPG',
    file: 'animals/panda/panda-geant.jpg', alt: 'Un mammifère noir et blanc assis en train de manger des tiges de bambou.',
    credit: 'Wikimedia Commons · CC BY-SA 3.0',
    source: commons + 'Grosser_Panda.JPG', license: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
  cheetah: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/5/54/Cheetah.JPG',
    file: 'animals/guepard/guepard.jpg', alt: 'Portrait d’un félin tacheté présentant deux lignes noires sous les yeux.',
    credit: 'Erik Damen · Domaine public',
    source: commons + 'Cheetah.JPG', license: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  olympicRings: {
    type: 'image', stage: 'question',
    url: 'https://upload.wikimedia.org/wikipedia/commons/5/58/Olympic_rings.png',
    file: 'sports/jo/anneaux-olympiques.png', alt: 'Cinq anneaux entrelacés de couleurs bleu, jaune, noir, vert et rouge.',
    credit: 'CIO · Wikimedia Commons',
    source: commons + 'Olympic_rings.png',
  },
}

const moonGallery = { type: 'image', stage: 'question', items: [mediaImages.moon, ...moonStills] }
const netflixGallery = 'https://www.netflix.com/tudum/galleries/millie-bobby-brown-eleven-photos-stranger-things'
const strangerGallery = {
  type: 'image', stage: 'question',
  items: [
    ['AAAAQX5_8RDA8z5xOcIi7PUaqWodIUb8H-vVb8EIaG8dZhRbHkAi95Bm8-Syjq09TVbPAt313oZ5d-f5wdW2nCDb8x8hJ-xnINFlVz90X123eKdHPi3JN-GI03I3__Vvqndm46lnoiohnCeIdjBvtTJg9l30ID4.jpg?r=b21', 'Eleven dans la première saison.'],
    ['AAAAQZh4DYVn0gcMb6VkzDCszgkSlN98OV6CKHN-XBvPzHu6rrXinozyknJvxJgcCPeVfS9E1oOgD4PCOj957MP47G1yHG1AF3o8aKNN-4zX8k7uFqaT8FGwIm9Yef-mvS1QqMdxZDblbtKXXk82_apgYLRMako.jpg?r=ba8', 'Mike et Eleven.'],
    ['AAAAQZlmYsmO9B8Pu0FdUSeye8TovGh4nO77xp2AbfBpQWmgbC8JFi9Aw84wgguUA-MmIEzT3mwlf4msijfCEgsxkEQy5cOi47ZeC7s_rQu3b_m4DWnoHq3MV-4N7RvnEtCmAbmq8KTYbpe05ZxhSNnQRepNmqo.jpg?r=ff4', 'Eleven et Lucas.'],
    ['AAAAQQIu3R4ZWKxo-sho18E1nAFBzDrIvmSgutqxeAWER_YaRAM72Op3wVLSvqt-gH7ZyN11U6S6gOpTooO8oLmsLgEW5F1-neLjdBsgH2eLcPFjferu9zkoDLkjwR-xRBXdCQIjaBxdBPoVcE0z5MwFFvVkepw.jpg?r=523', 'Joyce, Eleven et Hopper.'],
  ].map(([path, alt], index) => ({
    file: 'cinema/stranger-things/stranger-things-0' + (index + 1) + '.jpg',
    url: 'https://dnm.nflximg.net/api/v6/a01MIaQTUgSJoLaS_OCn68Eg3hU/' + path,
    alt, credit: 'Netflix Tudum', source: netflixGallery,
  })),
}

function youtubeImage(id, file, alt, credit) {
  return {
    type: 'image', stage: 'question', file, alt, credit,
    url: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
    source: 'https://www.youtube.com/watch?v=' + id,
  }
}

export const mediaLibrary = {
  doge: mediaImages.doge,
  'grumpy-cat': mediaImages.grumpy,
  'stranger-things': strangerGallery,
  'retour-vers-le-futur-2': mediaImages.hover,
  'voyage-dans-la-lune': moonGallery,
  'grande-vague': mediaImages.greatWave,
  'taj-mahal': mediaImages.tajMahal,
  colisee: mediaImages.colosseum,
  'panda-geant': mediaImages.giantPanda,
  guepard: mediaImages.cheetah,
  'anneaux-olympiques': mediaImages.olympicRings,
  'keyboard-cat': youtubeImage('J---aiyznGQ', 'memes/keyboard-cat/keyboard-cat.jpg', 'Un chat devant un clavier électronique.', 'Charlie Schmidt'),
  'nyan-cat': youtubeImage('2yJgwwDcgV8', 'memes/nyan-cat/nyan-cat.jpg', 'Un chat en pixel art dans l’espace.', 'NyanCat'),
  'me-at-the-zoo': youtubeImage('jNQXAC9IVRw', 'youtube/me-at-the-zoo/zoo.jpg', 'Un jeune homme devant l’enclos des éléphants d’un zoo.', 'jawed'),
  rickroll: youtubeImage('dQw4w9WgXcQ', 'memes/rickroll/rickroll.jpg', 'Un chanteur en trench-coat devant un grillage.', 'Rick Astley'),
}
