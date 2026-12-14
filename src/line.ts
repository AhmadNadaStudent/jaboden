import data from './alignment.json';

// Positive chainage runs towards Depok. Manggarai anchors the local scene.
export const noseZ = 7;
export const trainX = 5.55;
export const manggarai = 7;
export const span = 108;
export const southJoin = 116;
export const northJoin = -244;
const at=(i:number)=>data.chainage[i]-data.chainage[manggarai]+noseZ;

export const stops = [
  {code:'B01', name:'Jakarta Kota', z:at(0), color:0x446e66},
  {code:'B02', name:'Jayakarta', z:at(1), color:0xc48038},
  {code:'B03', name:'Mangga Besar', z:at(2), color:0x477388},
  {code:'B04', name:'Sawah Besar', z:at(3), color:0x438476},
  {code:'B05', name:'Juanda', z:at(4), color:0x93614d},
  {code:'B07', name:'Gondangdia', z:at(5), color:0x43827a},
  {code:'B08', name:'Cikini', z:at(6), color:0x496778},
  {code:'B09', name:'Manggarai', z:at(7), color:0xad2637},
  {code:'B10', name:'Tebet', z:at(8), color:0x4b6570},
  {code:'B11', name:'Cawang', z:at(9), color:0x356a89},
  {code:'B12', name:'Duren Kalibata', z:at(10), color:0xc46c37},
  {code:'B13', name:'Pasar Minggu Baru', z:at(11), color:0x457269},
  {code:'B14', name:'Pasar Minggu', z:at(12), color:0x4b769a},
  {code:'B15', name:'Tanjung Barat', z:at(13), color:0xae7044},
  {code:'B16', name:'Lenteng Agung', z:at(14), color:0x547966},
  {code:'B17', name:'Universitas Pancasila', z:at(15), color:0x775649},
  {code:'B18', name:'Universitas Indonesia', z:at(16), color:0xd7a536},
  {code:'B19', name:'Pondok Cina', z:at(17), color:0x48766d},
  {code:'B20', name:'Depok Baru', z:at(18), color:0x456987},
  {code:'B21', name:'Depok', z:at(19), color:0xb34b37},
] as const;

export const gambir = {code:'B06',name:'Gambir',z:data.gambir-data.chainage[manggarai]+noseZ,color:0x397956};
export type Stop = {code:string;name:string;z:number;color:number};
export const terminus = stops.length-1;
export const stopDistance = stops[manggarai+1].z - noseZ;

// Stop markers refer to the driving end. Both directions must keep all
// eight cars alongside the same platform, including Kota's buffer stops.
export const marker=(stop:Stop,dir:number)=>stop.z-(dir<0?155:0);
