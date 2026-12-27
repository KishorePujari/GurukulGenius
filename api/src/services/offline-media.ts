export const mediaTypes:Record<string,string>={pdf:'application/pdf',mp3:'audio/mpeg',mp4:'video/mp4'};

export function mediaSignature(type:string,bytes:Buffer,max=4*1024*1024){
  if(bytes.length<12 || bytes.length>max)return false;
  switch(type){
    case 'image/png':return bytes.toString('hex',0,8)==='89504e470d0a1a0a';
    case 'image/jpeg':return bytes.toString('hex',0,3)==='ffd8ff';
    case 'application/pdf':return bytes.toString('latin1',0,5)==='%PDF-' && bytes.subarray(-1024).includes('%%EOF');
    case 'audio/mpeg':return bytes.toString('latin1',0,3)==='ID3' || (bytes[0]===255 && (bytes[1]&230)===226);
    case 'video/mp4':return bytes.toString('latin1',4,8)==='ftyp' && bytes.readUInt32BE(0)<=bytes.length;
    default:return false;
  }
}
