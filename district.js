import {loadMap,prepareDistrict} from './maps.js'
self.onmessage=async ({data:place})=>{
  try{
    const map=await loadMap(place)
    const result=prepareDistrict(map,false)
    self.postMessage({ok:true,result},[result.pavement.pixels.buffer])
  }catch{
    self.postMessage({ok:false})
  }
}
