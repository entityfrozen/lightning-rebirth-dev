import net from 'node:net';

const PREFIX='/browse/u/';
export function validPublicIp(address){
  const family=net.isIP(address);
  if(family===4){
    const p=address.split('.').map(Number);
    if(p.some(x=>x<0||x>255))return false;
    const [a,b,c]=p;
    return !(a===0||a===10||a===127||a>=224||a===169&&b===254||
      a===100&&b>=64&&b<=127||a===172&&b>=16&&b<=31||
      a===192&&(b===168||b===0||b===88&&c===99)||
      a===198&&(b===18||b===19||b===51&&c===100)||
      a===203&&b===0&&c===113);
  }
  if(family===6){
    const v=new URL('http://['+address+']/').hostname.slice(1,-1);
    const parts=v.split(':');
    const first=parseInt(parts[0],16),second=parseInt(parts[1]||'0',16);
    // Only global unicast. Exclude special-use transition and documentation ranges.
    return first>=0x2000&&first<=0x3fff&&first!==0x2002&&
      !(first===0x2001&&(second<0x200||second===0xdb8))&&
      !(first===0x3fff&&second<0x1000);
  }
  return false;
}

export function targetURL(input,base){
  if(typeof input!=='string'||input.length>6000)throw Error('Invalid navigation URL');
  const result=new URL(input,base);
  if(!['http:','https:'].includes(result.protocol) || result.username || result.password ||
    (result.port && result.port!==(result.protocol==='https:'?'443':'80'))){
    throw Error('Only public HTTP and HTTPS destinations are allowed');
  }
  const host=result.hostname.replace(/^\[|\]$/g,'').toLowerCase();
  if(!host||host==='localhost'||host.endsWith('.localhost')||
    /\.(local|internal|test|invalid|onion)\.?$/.test(host)||
    host.endsWith('.')||net.isIP(host)&&!validPublicIp(host)){
    throw Error('Private destinations are not allowed');
  }
  result.hash='';
  return result;
}

export const encodeURL=value=>Buffer.from(targetURL(value).href).toString('base64url');
export function decodeURL(token){
  if(!/^[a-zA-Z0-9_-]{8,8192}$/.test(token||''))throw Error('Invalid URL token');
  const text=Buffer.from(token,'base64url').toString('utf8');
  return targetURL(text);
}
export function gatewayURL(input,base,key){
  const fragment=new URL(input,base).hash;
  const url=targetURL(input,base);
  return PREFIX+Buffer.from(url.href).toString('base64url')+'?key='+encodeURIComponent(key)+fragment;
}
