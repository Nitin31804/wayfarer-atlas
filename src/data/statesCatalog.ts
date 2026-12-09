import type { InterestCategory } from '../types/travel';

export interface StateCitySeed {
  id: string;
  name: string;
  tagline: string;
  lat: number;
  lng: number;
  hasMetro: boolean;
  categories: InterestCategory[];
}

export interface StateSeed {
  stateName: string;
  cities: StateCitySeed[];
}

export const COUNTRY_STATES_CATALOG: Record<string, StateSeed[]> = {
  India: [
    {
      stateName: 'Andhra Pradesh',
      cities: [
        { id: 'in-ap-vizag', name: 'Visakhapatnam', tagline: 'Coastal hills, RK Beach & Kailasagiri', lat: 17.6868, lng: 83.2185, hasMetro: false, categories: ['beaches', 'nature'] },
        { id: 'in-ap-tirupati', name: 'Tirupati', tagline: 'Hilltop temple town & Talakona falls', lat: 13.6288, lng: 79.4192, hasMetro: false, categories: ['culture', 'nature'] },
        { id: 'in-ap-araku', name: 'Araku Valley', tagline: 'Coffee plantations, Borra Caves & Eastern Ghats', lat: 18.3273, lng: 82.8775, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-ap-vijayawada', name: 'Vijayawada', tagline: 'Krishna riverfront, Undavalli Caves & Kanaka Durga', lat: 16.5062, lng: 80.648, hasMetro: false, categories: ['culture', 'food'] },
      ],
    },
    {
      stateName: 'Arunachal Pradesh',
      cities: [
        { id: 'in-ar-tawang', name: 'Tawang', tagline: 'High-altitude monastery, Sela Pass & lakes', lat: 27.586, lng: 91.8594, hasMetro: false, categories: ['adventure', 'culture'] },
        { id: 'in-ar-ziro', name: 'Ziro Valley', tagline: 'Pine hills, rice terraces & Apatani culture', lat: 27.5949, lng: 93.8385, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-ar-bomdila', name: 'Bomdila', tagline: 'Himalayan viewpoints, apple orchards & gompas', lat: 27.2645, lng: 92.4159, hasMetro: false, categories: ['nature', 'culture'] },
      ],
    },
    {
      stateName: 'Assam',
      cities: [
        { id: 'in-as-guwahati', name: 'Guwahati', tagline: 'Brahmaputra riverfronts, Kamakhya & river islands', lat: 26.1445, lng: 91.7362, hasMetro: false, categories: ['culture', 'nature'] },
        { id: 'in-as-kaziranga', name: 'Kaziranga', tagline: 'One-horned rhino sanctuary & tea gardens', lat: 26.5775, lng: 93.1711, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-as-majuli', name: 'Majuli', tagline: 'World’s largest river island & Satra monasteries', lat: 26.95, lng: 94.1667, hasMetro: false, categories: ['hidden', 'culture'] },
      ],
    },
    {
      stateName: 'Bihar',
      cities: [
        { id: 'in-br-bodhgaya', name: 'Bodh Gaya', tagline: 'Mahabodhi UNESCO site & peace parks', lat: 24.6961, lng: 84.987, hasMetro: false, categories: ['culture', 'hidden'] },
        { id: 'in-br-patna', name: 'Patna', tagline: 'Ganga ghats, Golghar & Bihar Museum', lat: 25.5941, lng: 85.1376, hasMetro: true, categories: ['culture', 'food'] },
        { id: 'in-br-rajgir', name: 'Rajgir & Nalanda', tagline: 'Ancient university ruins, ropeway & hot springs', lat: 25.0282, lng: 85.4209, hasMetro: false, categories: ['culture', 'nature'] },
      ],
    },
    {
      stateName: 'Chhattisgarh',
      cities: [
        { id: 'in-cg-jagdalpur', name: 'Jagdalpur', tagline: 'Chitrakote Falls & Kotumsar limestone caves', lat: 19.0748, lng: 82.0087, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-cg-raipur', name: 'Raipur', tagline: 'Nandan Van Zoo, Marine Drive & lakes', lat: 21.2514, lng: 81.6296, hasMetro: false, categories: ['nature', 'food'] },
        { id: 'in-cg-sirpur', name: 'Sirpur', tagline: 'Ancient brick temples & Mahanadi riverfront', lat: 21.3446, lng: 82.1815, hasMetro: false, categories: ['culture', 'hidden'] },
      ],
    },
    {
      stateName: 'Delhi NCR',
      cities: [
        { id: 'in-delhi', name: 'New Delhi', tagline: 'Lutyens parks, India Gate, Lodhi Art & Metro', lat: 28.6139, lng: 77.209, hasMetro: true, categories: ['culture', 'food', 'nature', 'art'] },
        { id: 'in-dl-old', name: 'Old Delhi (Chandni Chowk)', tagline: 'Red Fort, Jama Masjid & Paranthe Wali Gali', lat: 28.6506, lng: 77.2303, hasMetro: true, categories: ['food', 'culture'] },
        { id: 'in-dl-south', name: 'South Delhi (Hauz Khas)', tagline: 'Qutub Minar, Deer Park & lakeside cafes', lat: 28.5494, lng: 77.2001, hasMetro: true, categories: ['nightlife', 'nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Goa',
      cities: [
        { id: 'in-goa', name: 'North Goa (Baga & Calangute)', tagline: 'Vibrant beaches, forts, shacks & nightlife', lat: 15.5439, lng: 73.7553, hasMetro: false, categories: ['beaches', 'nightlife', 'food'] },
        { id: 'in-ga-panaji', name: 'Panaji & Old Goa', tagline: 'Fontainhas Latin Quarter, basilicas & Mandovi cruise', lat: 15.4909, lng: 73.8278, hasMetro: false, categories: ['culture', 'art', 'food'] },
        { id: 'in-ga-south', name: 'South Goa (Palolem)', tagline: 'Serene crescent beaches, Cabo de Rama & kayaks', lat: 15.01, lng: 74.0232, hasMetro: false, categories: ['beaches', 'nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Gujarat',
      cities: [
        { id: 'in-gj-ahmedabad', name: 'Ahmedabad', tagline: 'Sabarmati riverfront, stepwells & Manek Chowk', lat: 23.0225, lng: 72.5714, hasMetro: true, categories: ['culture', 'food', 'art'] },
        { id: 'in-gj-kutch', name: 'Bhuj & Rann of Kutch', tagline: 'White salt desert, moonlit dunes & craft villages', lat: 23.242, lng: 69.6669, hasMetro: false, categories: ['hidden', 'nature'] },
        { id: 'in-gj-gir', name: 'Gir & Somnath', tagline: 'Asiatic lion safari & coastal heritage temple', lat: 21.1243, lng: 70.8242, hasMetro: false, categories: ['nature', 'culture'] },
        { id: 'in-gj-kevadia', name: 'Statue of Unity (Kevadia)', tagline: 'Narmada valley gardens, Valley of Flowers & dam', lat: 21.838, lng: 73.7191, hasMetro: false, categories: ['adventure', 'nature'] },
      ],
    },
    {
      stateName: 'Haryana',
      cities: [
        { id: 'in-hr-gurugram', name: 'Gurugram', tagline: 'CyberHub, Sultanpur Bird Sanctuary & Aravallis', lat: 28.4595, lng: 77.0266, hasMetro: true, categories: ['food', 'nightlife', 'nature'] },
        { id: 'in-hr-faridabad', name: 'Faridabad (Surajkund)', tagline: 'Surajkund Lake, Badkhal & Aravalli trails', lat: 28.4089, lng: 77.3178, hasMetro: true, categories: ['nature', 'culture'] },
        { id: 'in-hr-kurukshetra', name: 'Kurukshetra', tagline: 'Brahma Sarovar & heritage museums', lat: 29.9695, lng: 76.8783, hasMetro: false, categories: ['culture', 'hidden'] },
        { id: 'in-hr-morni', name: 'Panchkula (Morni Hills)', tagline: 'Tikkar Taal lake & Shivalik hill picnic trails', lat: 30.6942, lng: 77.0869, hasMetro: false, categories: ['nature', 'adventure'] },
      ],
    },
    {
      stateName: 'Himachal Pradesh',
      cities: [
        { id: 'in-hp-shimla', name: 'Shimla', tagline: 'Mall Road, toy train, Jakhoo Hill & cedar trails', lat: 31.1048, lng: 77.1734, hasMetro: false, categories: ['nature', 'culture'] },
        { id: 'in-hp-manali', name: 'Manali', tagline: 'Solang Valley, Rohtang & Old Manali cafes', lat: 32.2432, lng: 77.1892, hasMetro: false, categories: ['adventure', 'nature'] },
        { id: 'in-hp-dharamshala', name: 'Dharamshala & McLeod Ganj', tagline: 'Triund trek, Dalai Lama temple & mountain cafes', lat: 32.219, lng: 76.3234, hasMetro: false, categories: ['culture', 'nature', 'hidden'] },
        { id: 'in-hp-spiti', name: 'Spiti Valley', tagline: 'Key Monastery, Chandra Tal & high-desert passes', lat: 32.2461, lng: 78.0349, hasMetro: false, categories: ['adventure', 'hidden'] },
      ],
    },
    {
      stateName: 'Jammu & Kashmir',
      cities: [
        { id: 'in-jk-srinagar', name: 'Srinagar', tagline: 'Dal Lake shikaras, Mughal gardens & old town', lat: 34.0837, lng: 74.7973, hasMetro: false, categories: ['nature', 'culture'] },
        { id: 'in-jk-gulmarg', name: 'Gulmarg', tagline: 'Gondola cable car & alpine snow meadows', lat: 34.0484, lng: 74.3805, hasMetro: false, categories: ['adventure', 'nature'] },
        { id: 'in-jk-pahalgam', name: 'Pahalgam', tagline: 'Betaab Valley, Lidder River & pine treks', lat: 34.0161, lng: 75.315, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-jk-jammu', name: 'Jammu', tagline: 'Bahu Fort, Raghunath Bazaar & Mansar Lake', lat: 32.7266, lng: 74.857, hasMetro: false, categories: ['culture', 'food'] },
      ],
    },
    {
      stateName: 'Jharkhand',
      cities: [
        { id: 'in-jh-ranchi', name: 'Ranchi', tagline: 'Hundru, Dassam & Jonha waterfalls & Tagore Hill', lat: 23.3441, lng: 85.3096, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-jh-netarhat', name: 'Netarhat', tagline: 'Queen of Chotanagpur sunrise & pine forests', lat: 23.4833, lng: 84.2667, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-jh-jamshedpur', name: 'Jamshedpur', tagline: 'Jubilee Park, Dimna Lake & Dalma hills', lat: 22.8046, lng: 86.2029, hasMetro: false, categories: ['nature', 'food'] },
      ],
    },
    {
      stateName: 'Karnataka',
      cities: [
        { id: 'in-bengaluru', name: 'Bengaluru', tagline: 'Lalbagh & Cubbon gardens, cafes & breweries', lat: 12.9716, lng: 77.5946, hasMetro: true, categories: ['nature', 'food', 'nightlife'] },
        { id: 'in-ka-mysuru', name: 'Mysuru', tagline: 'Mysore Palace, Chamundi Hill & Brindavan Gardens', lat: 12.2958, lng: 76.6394, hasMetro: false, categories: ['culture', 'art'] },
        { id: 'in-ka-coorg', name: 'Coorg', tagline: 'Coffee estates, Abbey Falls & misty peaks', lat: 12.3375, lng: 75.8069, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-ka-hampi', name: 'Hampi', tagline: 'UNESCO boulder ruins, Tungabhadra & sunsets', lat: 15.335, lng: 76.46, hasMetro: false, categories: ['culture', 'adventure'] },
      ],
    },
    {
      stateName: 'Kerala',
      cities: [
        { id: 'in-kochi', name: 'Kochi', tagline: 'Fort Kochi, Chinese fishing nets & spice lanes', lat: 9.9312, lng: 76.2673, hasMetro: true, categories: ['hidden', 'beaches', 'food'] },
        { id: 'in-kl-munnar', name: 'Munnar', tagline: 'Tea plantations, Eravikulam & misty Western Ghats', lat: 10.0889, lng: 77.0595, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-kl-alleppey', name: 'Alleppey', tagline: 'Backwater houseboats, lagoons & Marari beach', lat: 9.4981, lng: 76.3388, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-kl-varkala', name: 'Varkala', tagline: 'Red laterite cliff beach & sunset cafes', lat: 8.7379, lng: 76.7163, hasMetro: false, categories: ['beaches', 'nightlife'] },
      ],
    },
    {
      stateName: 'Ladakh',
      cities: [
        { id: 'in-la-leh', name: 'Leh', tagline: 'Shanti Stupa, Leh Palace & Magnetic Hill', lat: 34.1526, lng: 77.5771, hasMetro: false, categories: ['adventure', 'culture'] },
        { id: 'in-la-nubra', name: 'Nubra Valley', tagline: 'Hunder sand dunes, Diskit & Khardung La', lat: 34.5539, lng: 77.5619, hasMetro: false, categories: ['adventure', 'nature'] },
        { id: 'in-la-pangong', name: 'Pangong Tso', tagline: 'Turquoise high-altitude Himalayan lake', lat: 33.7595, lng: 78.6674, hasMetro: false, categories: ['nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Madhya Pradesh',
      cities: [
        { id: 'in-mp-bhopal', name: 'Bhopal', tagline: 'Upper Lake, Van Vihar & Bhimbetka caves', lat: 23.2599, lng: 77.4126, hasMetro: true, categories: ['nature', 'culture'] },
        { id: 'in-mp-indore', name: 'Indore', tagline: 'Sarafa night street food, Rajwada & Mandu', lat: 22.7196, lng: 75.8577, hasMetro: true, categories: ['food', 'culture'] },
        { id: 'in-mp-khajuraho', name: 'Khajuraho', tagline: 'UNESCO carved temples & Panna tiger reserve', lat: 24.8318, lng: 79.9199, hasMetro: false, categories: ['culture', 'art'] },
        { id: 'in-mp-ujjain', name: 'Ujjain', tagline: 'Mahakaleshwar, Shipra ghats & heritage observatories', lat: 23.1765, lng: 75.7885, hasMetro: false, categories: ['culture', 'hidden'] },
      ],
    },
    {
      stateName: 'Maharashtra',
      cities: [
        { id: 'in-mumbai', name: 'Mumbai', tagline: 'Marine Drive, Colaba, street vada pav & ferries', lat: 19.076, lng: 72.8777, hasMetro: true, categories: ['food', 'nightlife', 'art'] },
        { id: 'in-mh-pune', name: 'Pune', tagline: 'Shaniwar Wada, Sinhagad Fort & FC Road cafes', lat: 18.5204, lng: 73.8567, hasMetro: true, categories: ['culture', 'food', 'nature'] },
        { id: 'in-mh-lonavala', name: 'Lonavala & Mahabaleshwar', tagline: 'Sahyadri viewpoints, waterfalls & strawberry farms', lat: 18.7557, lng: 73.4091, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-mh-aurangabad', name: 'Aurangabad (Ajanta-Ellora)', tagline: 'UNESCO rock-cut caves & Bibi Ka Maqbara', lat: 19.8762, lng: 75.3433, hasMetro: false, categories: ['culture', 'art'] },
      ],
    },
    {
      stateName: 'Manipur',
      cities: [
        { id: 'in-mn-imphal', name: 'Imphal', tagline: 'Kangla Fort, Ima Keithel & war memorials', lat: 24.817, lng: 93.9368, hasMetro: false, categories: ['culture', 'hidden'] },
        { id: 'in-mn-loktak', name: 'Loktak Lake', tagline: 'Floating phumdi islands & Keibul Lamjao park', lat: 24.559, lng: 93.814, hasMetro: false, categories: ['nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Meghalaya',
      cities: [
        { id: 'in-ml-shillong', name: 'Shillong', tagline: 'Umiam Lake, Police Bazar & live music cafes', lat: 25.5788, lng: 91.8933, hasMetro: false, categories: ['nature', 'nightlife'] },
        { id: 'in-ml-cherrapunji', name: 'Cherrapunji (Sohra)', tagline: 'Nohkalikai Falls & double-decker root bridges', lat: 25.2702, lng: 91.7323, hasMetro: false, categories: ['adventure', 'nature'] },
        { id: 'in-ml-dawki', name: 'Dawki & Mawlynnong', tagline: 'Crystal-clear Umngot River & cleanest village', lat: 25.184, lng: 92.019, hasMetro: false, categories: ['nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Mizoram',
      cities: [
        { id: 'in-mz-aizawl', name: 'Aizawl', tagline: 'Ridgeline viewpoints, Durtlang Hills & Mizo culture', lat: 23.7271, lng: 92.7176, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-mz-champhai', name: 'Champhai', tagline: 'Rih Dil lake views, vineyards & Myanmar hills', lat: 23.4566, lng: 93.3282, hasMetro: false, categories: ['nature', 'culture'] },
      ],
    },
    {
      stateName: 'Nagaland',
      cities: [
        { id: 'in-nl-kohima', name: 'Kohima', tagline: 'Dzukou Valley treks, Kisama Heritage & war cemetery', lat: 25.6751, lng: 94.1086, hasMetro: false, categories: ['adventure', 'culture'] },
        { id: 'in-nl-khonoma', name: 'Khonoma', tagline: 'Asia’s first green village & terraced hills', lat: 25.653, lng: 94.022, hasMetro: false, categories: ['nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Odisha',
      cities: [
        { id: 'in-od-puri', name: 'Puri & Konark', tagline: 'Konark Sun Temple, Golden Beach & Jagannath', lat: 19.8135, lng: 85.8312, hasMetro: false, categories: ['culture', 'beaches'] },
        { id: 'in-od-bhubaneswar', name: 'Bhubaneswar', tagline: 'Lingaraj Temple, Udayagiri caves & museums', lat: 20.2961, lng: 85.8245, hasMetro: false, categories: ['culture', 'art'] },
        { id: 'in-od-chilika', name: 'Chilika Lake', tagline: 'Irrawaddy dolphins, bird islands & lagoon boats', lat: 19.723, lng: 85.318, hasMetro: false, categories: ['nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Puducherry',
      cities: [
        { id: 'in-py-pondicherry', name: 'Puducherry (White Town)', tagline: 'French Quarter, Promenade Beach & boulangeries', lat: 11.9416, lng: 79.8083, hasMetro: false, categories: ['beaches', 'art', 'food'] },
        { id: 'in-py-auroville', name: 'Auroville & Serenity Beach', tagline: 'Matrimandir gardens, surf cafes & forest paths', lat: 12.007, lng: 79.8106, hasMetro: false, categories: ['nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Punjab',
      cities: [
        { id: 'in-pb-amritsar', name: 'Amritsar', tagline: 'Golden Temple, Jallianwala Bagh & Amritsari kulchas', lat: 31.634, lng: 74.8723, hasMetro: false, categories: ['culture', 'food'] },
        { id: 'in-pb-chandigarh', name: 'Chandigarh', tagline: 'Rock Garden, Sukhna Lake & Rose Garden', lat: 30.7333, lng: 76.7794, hasMetro: false, categories: ['art', 'nature'] },
        { id: 'in-pb-patiala', name: 'Patiala', tagline: 'Qila Mubarak, Sheesh Mahal & Baradari Gardens', lat: 30.3398, lng: 76.3869, hasMetro: false, categories: ['culture', 'hidden'] },
      ],
    },
    {
      stateName: 'Rajasthan',
      cities: [
        { id: 'in-jaipur', name: 'Jaipur', tagline: 'Amber Fort, Hawa Mahal & Johari Bazaar', lat: 26.9124, lng: 75.7873, hasMetro: true, categories: ['culture', 'art', 'food'] },
        { id: 'in-udaipur', name: 'Udaipur', tagline: 'Lake Pichola palaces & Aravalli sunset hills', lat: 24.5854, lng: 73.7125, hasMetro: false, categories: ['culture', 'nature', 'hidden'] },
        { id: 'in-rj-jodhpur', name: 'Jodhpur', tagline: 'Blue City lanes, Mehrangarh Fort & stepwells', lat: 26.2389, lng: 73.0243, hasMetro: false, categories: ['culture', 'hidden'] },
        { id: 'in-rj-jaisalmer', name: 'Jaisalmer', tagline: 'Golden Fort, Sam sand dunes & desert camps', lat: 26.9157, lng: 70.9083, hasMetro: false, categories: ['adventure', 'culture'] },
      ],
    },
    {
      stateName: 'Sikkim',
      cities: [
        { id: 'in-sk-gangtok', name: 'Gangtok', tagline: 'MG Marg, Tsomgo Lake & Rumtek Monastery', lat: 27.3314, lng: 88.6138, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-sk-pelling', name: 'Pelling', tagline: 'Kanchenjunga skywalk & Pemayangtse Monastery', lat: 27.3198, lng: 88.2401, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-sk-lachung', name: 'Lachung & Yumthang', tagline: 'Valley of Flowers, snow streams & hot springs', lat: 27.6891, lng: 88.7431, hasMetro: false, categories: ['adventure', 'nature'] },
      ],
    },
    {
      stateName: 'Tamil Nadu',
      cities: [
        { id: 'in-tn-chennai', name: 'Chennai', tagline: 'Marina Beach, Mylapore temples & filter coffee', lat: 13.0827, lng: 80.2707, hasMetro: true, categories: ['culture', 'beaches', 'food'] },
        { id: 'in-tn-ooty', name: 'Ooty', tagline: 'Nilgiri mountain railway, tea estates & lakes', lat: 11.4102, lng: 76.695, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-tn-madurai', name: 'Madurai', tagline: 'Meenakshi Amman Temple & night food streets', lat: 9.9252, lng: 78.1198, hasMetro: false, categories: ['culture', 'food'] },
        { id: 'in-tn-kanyakumari', name: 'Kanyakumari', tagline: 'Triveni Sangam sunrise, Vivekananda Rock & coast', lat: 8.0883, lng: 77.5385, hasMetro: false, categories: ['beaches', 'culture'] },
      ],
    },
    {
      stateName: 'Telangana',
      cities: [
        { id: 'in-ts-hyderabad', name: 'Hyderabad', tagline: 'Charminar, Golconda Fort, Hussain Sagar & biryani', lat: 17.385, lng: 78.4867, hasMetro: true, categories: ['culture', 'food'] },
        { id: 'in-ts-warangal', name: 'Warangal', tagline: 'Thousand Pillar Temple, Ramappa UNESCO & fort', lat: 17.9689, lng: 79.5941, hasMetro: false, categories: ['culture', 'hidden'] },
        { id: 'in-ts-nagarjuna', name: 'Nagarjuna Sagar', tagline: 'Ethipothala waterfalls, island museum & dam', lat: 16.5758, lng: 79.3125, hasMetro: false, categories: ['nature', 'culture'] },
      ],
    },
    {
      stateName: 'Tripura',
      cities: [
        { id: 'in-tr-agartala', name: 'Agartala', tagline: 'Ujjayanta Palace, Heritage Park & bamboo crafts', lat: 23.8315, lng: 91.2868, hasMetro: false, categories: ['culture', 'hidden'] },
        { id: 'in-tr-neermahal', name: 'Neermahal (Melaghar)', tagline: 'Rudrasagar lake palace & Unakoti rock carvings', lat: 23.495, lng: 91.326, hasMetro: false, categories: ['culture', 'nature'] },
      ],
    },
    {
      stateName: 'Uttar Pradesh',
      cities: [
        { id: 'in-agra', name: 'Agra', tagline: 'Taj Mahal sunrise, Agra Fort & Mughlai kitchens', lat: 27.1767, lng: 78.0081, hasMetro: true, categories: ['culture', 'art'] },
        { id: 'in-varanasi', name: 'Varanasi', tagline: 'Ancient Ganga ghats, evening aarti & silk lanes', lat: 25.3176, lng: 82.9739, hasMetro: false, categories: ['culture', 'hidden'] },
        { id: 'in-up-lucknow', name: 'Lucknow', tagline: 'Bara Imambara, Rumi Darwaza & Tunday kebabs', lat: 26.8467, lng: 80.9462, hasMetro: true, categories: ['culture', 'food'] },
        { id: 'in-up-mathura', name: 'Mathura & Vrindavan', tagline: 'Prem Mandir, Yamuna ghats & heritage temples', lat: 27.4924, lng: 77.6737, hasMetro: false, categories: ['culture', 'food'] },
      ],
    },
    {
      stateName: 'Uttarakhand',
      cities: [
        { id: 'in-rishikesh', name: 'Rishikesh', tagline: 'Ganga rafting, Laxman Jhula & riverside cafes', lat: 30.0869, lng: 78.2676, hasMetro: false, categories: ['adventure', 'nature'] },
        { id: 'in-uk-nainital', name: 'Nainital', tagline: 'Naini Lake boating, Snow View cable car & Mall Road', lat: 29.3919, lng: 79.4542, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-uk-mussoorie', name: 'Mussoorie', tagline: 'Kempty Falls, Camel’s Back Road & Lal Tibba', lat: 30.4598, lng: 78.0644, hasMetro: false, categories: ['nature', 'food'] },
        { id: 'in-uk-auli', name: 'Auli', tagline: 'Himalayan ski slopes, ropeway & Nanda Devi views', lat: 30.528, lng: 79.566, hasMetro: false, categories: ['adventure', 'nature'] },
      ],
    },
    {
      stateName: 'West Bengal',
      cities: [
        { id: 'in-wb-kolkata', name: 'Kolkata', tagline: 'Victoria Memorial, Howrah Bridge & Park Street', lat: 22.5726, lng: 88.3639, hasMetro: true, categories: ['culture', 'food', 'art'] },
        { id: 'in-wb-darjeeling', name: 'Darjeeling', tagline: 'Tea gardens, Tiger Hill sunrise & toy train', lat: 27.041, lng: 88.2663, hasMetro: false, categories: ['nature', 'hidden'] },
        { id: 'in-wb-kalimpong', name: 'Kalimpong', tagline: 'Deolo Hill, orchid nurseries & Teesta rafting', lat: 27.0594, lng: 88.4695, hasMetro: false, categories: ['nature', 'adventure'] },
        { id: 'in-wb-sundarbans', name: 'Sundarbans', tagline: 'Mangrove boat safaris & tiger reserve creeks', lat: 21.9497, lng: 89.1833, hasMetro: false, categories: ['nature', 'hidden'] },
      ],
    },
  ],
  Russia: [
    {
      stateName: 'Moscow & Central Russia',
      cities: [
        { id: 'ru-moscow', name: 'Moscow', tagline: 'Kremlin, Red Square, Gorky Park & Metro palaces', lat: 55.7558, lng: 37.6173, hasMetro: true, categories: ['culture', 'art', 'food'] },
        { id: 'ru-suzdal', name: 'Suzdal & Vladimir', tagline: 'Golden Ring onion-domed monasteries & wooden villages', lat: 56.419, lng: 40.449, hasMetro: false, categories: ['culture', 'hidden'] },
      ],
    },
    {
      stateName: 'Saint Petersburg & Leningrad',
      cities: [
        { id: 'ru-spb', name: 'Saint Petersburg', tagline: 'Hermitage Museum, Neva canals & White Nights', lat: 59.9343, lng: 30.3351, hasMetro: true, categories: ['art', 'culture', 'nightlife'] },
        { id: 'ru-peterhof', name: 'Peterhof & Pushkin', tagline: 'Grand imperial palaces, golden fountains & parks', lat: 59.884, lng: 29.908, hasMetro: false, categories: ['culture', 'nature'] },
      ],
    },
    {
      stateName: 'Krasnodar Krai (Black Sea)',
      cities: [
        { id: 'ru-sochi', name: 'Sochi', tagline: 'Black Sea coast, Krasnaya Polyana peaks & Olympic Park', lat: 43.6028, lng: 39.7342, hasMetro: false, categories: ['beaches', 'adventure', 'nature'] },
        { id: 'ru-krasnodar', name: 'Krasnodar', tagline: 'Galitsky Park, Krasnaya Street & Kuban cafes', lat: 45.0355, lng: 38.9753, hasMetro: false, categories: ['nature', 'food'] },
      ],
    },
    {
      stateName: 'Republic of Tatarstan',
      cities: [
        { id: 'ru-kazan', name: 'Kazan', tagline: 'Kazan Kremlin, Kul Sharif Mosque & Tatar cuisine', lat: 55.7961, lng: 49.1064, hasMetro: true, categories: ['culture', 'food', 'art'] },
      ],
    },
    {
      stateName: 'Irkutsk Oblast (Lake Baikal)',
      cities: [
        { id: 'ru-irkutsk', name: 'Irkutsk', tagline: 'Historic wooden lace houses & Angara embankment', lat: 52.2869, lng: 104.305, hasMetro: false, categories: ['culture', 'hidden'] },
        { id: 'ru-baikal', name: 'Listvyanka & Olkhon Island', tagline: 'World’s deepest freshwater lake & ice/cliff trails', lat: 51.853, lng: 104.868, hasMetro: false, categories: ['nature', 'adventure'] },
      ],
    },
    {
      stateName: 'Primorsky Krai (Far East)',
      cities: [
        { id: 'ru-vladivostok', name: 'Vladivostok', tagline: 'Golden Horn Bay bridges, Russky Island & seafood', lat: 43.1155, lng: 131.8855, hasMetro: false, categories: ['beaches', 'food', 'adventure'] },
      ],
    },
    {
      stateName: 'Kamchatka Krai',
      cities: [
        { id: 'ru-kamchatka', name: 'Petropavlovsk-Kamchatsky', tagline: 'Avacha volcanoes, geyser valleys & Pacific bays', lat: 53.037, lng: 158.655, hasMetro: false, categories: ['adventure', 'nature'] },
      ],
    },
    {
      stateName: 'Kaliningrad Oblast',
      cities: [
        { id: 'ru-kaliningrad', name: 'Kaliningrad', tagline: 'Baltic amber coast, Curonian Spit & cathedral', lat: 54.7104, lng: 20.4522, hasMetro: false, categories: ['beaches', 'culture', 'hidden'] },
      ],
    },
    {
      stateName: 'Sverdlovsk Oblast (Urals)',
      cities: [
        { id: 'ru-yekaterinburg', name: 'Yekaterinburg', tagline: 'Ural Mountains border, Iset riverfront & museums', lat: 56.8389, lng: 60.6057, hasMetro: true, categories: ['culture', 'art'] },
      ],
    },
    {
      stateName: 'Republic of Karelia',
      cities: [
        { id: 'ru-karelia', name: 'Petrozavodsk & Kizhi', tagline: 'Lake Onega, Ruskeala marble canyon & pine forests', lat: 61.7849, lng: 34.3469, hasMetro: false, categories: ['nature', 'hidden'] },
      ],
    },
    {
      stateName: 'Altai Republic',
      cities: [
        { id: 'ru-altai', name: 'Gorno-Altaysk & Katun', tagline: 'Turquoise alpine rivers, Chuya Highway & peaks', lat: 51.958, lng: 85.96, hasMetro: false, categories: ['adventure', 'nature'] },
      ],
    },
    {
      stateName: 'Murmansk Oblast (Arctic)',
      cities: [
        { id: 'ru-murmansk', name: 'Murmansk & Teriberka', tagline: 'Northern Lights, Arctic Ocean coast & tundra', lat: 68.9585, lng: 33.0827, hasMetro: false, categories: ['adventure', 'hidden'] },
      ],
    },
  ],
};
