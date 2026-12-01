// A small, deliberately non-HTML Markdown subset. Model output is untrusted.
export function safeLink(value){
 try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
export function parseBlocks(text){
 const lines=String(text??'').replace(/\r\n?/g,'\n').split('\n'),blocks=[];
 let i=0;
 const fence=/^\s*\x60{3,}([a-zA-Z0-9_+.#-]*)\s*$/;
 const heading=/^(#{1,6})\s+(.+)$/;
 const list=/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/;
 const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(cell=>cell.trim());
 const isTable=(i)=>lines[i]?.includes('|')&&lines[i+1]?.includes('|')&&cells(lines[i+1]).length===cells(lines[i]).length&&cells(lines[i+1]).every(cell=>/^:?-{3,}:?$/.test(cell));
 const special=line=>fence.test(line)||heading.test(line)||list.test(line)||/^>\s?/.test(line)||/^[-*_]{3,}\s*$/.test(line);
 while(i<lines.length){
  const line=lines[i];if(!line.trim()){i++;continue;}
  const f=line.match(fence);if(f){i++;const content=[];while(i<lines.length&&!/^\s*\x60{3,}\s*$/.test(lines[i]))content.push(lines[i++]);if(i<lines.length)i++;blocks.push({type:'code',language:f[1]||'text',text:content.join('\n')});continue;}
  if(isTable(i)){const headers=cells(line),rows=[];i+=2;while(i<lines.length&&lines[i].includes('|')&&lines[i].trim()){const row=cells(lines[i++]);rows.push(headers.map((_,j)=>row[j]||''));}blocks.push({type:'table',headers,rows});continue;}
  const h=line.match(heading);if(h){blocks.push({type:'heading',level:Math.min(4,h[1].length+1),text:h[2]});i++;continue;}
  const l=line.match(list);if(l){const ordered=!!l[2],items=[];while(i<lines.length){const m=lines[i].match(list);if(!m||!!m[2]!==ordered)break;items.push(m[3]);i++;}blocks.push({type:'list',ordered,items,start:ordered?Math.min(9999,Math.max(1,Number(l[2]))):1});continue;}
  if(/^>\s?/.test(line)){const content=[];while(i<lines.length&&/^>\s?/.test(lines[i]))content.push(lines[i++].replace(/^>\s?/,''));blocks.push({type:'quote',text:content.join('\n')});continue;}
  if(/^[-*_]{3,}\s*$/.test(line)){blocks.push({type:'rule'});i++;continue;}
  const content=[line];i++;while(i<lines.length&&lines[i].trim()&&!special(lines[i])&&!isTable(i))content.push(lines[i++]);blocks.push({type:'paragraph',text:content.join('\n')});
 }
 return blocks;
}
export function inlineTokens(text,sources=[],{hideCitations=false}={}){
 const pattern=/\x60([^\x60\n]+)\x60|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\]\n]+)\]\(([^)\s]+)\)|\[(\d{1,3})\]/g;
 const tokens=[];let offset=0;
 for(const m of String(text).matchAll(pattern)){
  if(m.index>offset)tokens.push({type:'text',text:text.slice(offset,m.index)});
  if(m[1])tokens.push({type:'code',text:m[1]});
  else if(m[2])tokens.push({type:'strong',text:m[2]});
  else if(m[3])tokens.push({type:'em',text:m[3]});
  else if(m[6]){const source=sources[Number(m[6])-1],url=safeLink(source?.url);if(!(hideCitations&&source))tokens.push(url?{type:'citation',text:m[0],url,title:source.title||url}:{type:'text',text:m[0]});}
  else {const url=safeLink(m[5]);tokens.push(url?{type:'link',text:m[4],url}:{type:'text',text:m[0]});}
  offset=m.index+m[0].length;
 }
 if(offset<text.length)tokens.push({type:'text',text:text.slice(offset)});
 return tokens;
}
function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
function appendInline(parent,text,sources=[],options={}){
 for(const token of inlineTokens(text,sources,options)){
  if(token.type==='text'){parent.append(document.createTextNode(token.text));continue;}
  const linked=token.type==='link'||token.type==='citation';const n=node(linked?'a':token.type,token.text);
  if(linked){n.href=token.url;n.target='_blank';n.rel='noopener noreferrer';}if(token.type==='citation'){n.className='prism-citation';n.title=token.title;n.setAttribute('aria-label',token.text+' '+token.title);}
  parent.append(n);
 }
}
export function copyButton(text,label='Copy'){
 const b=node('button',label,'prism-copy');b.type='button';
 b.onclick=async()=>{try{await navigator.clipboard.writeText(text);b.textContent='Copied';}catch{b.textContent='Copy unavailable';}setTimeout(()=>{b.textContent=label;},1800);};
 return b;
}
export function renderMarkdown(target,text,sources=[],options={}){
 for(const block of parseBlocks(text)){
  if(block.type==='code'){
   const box=node('div',null,'prism-code'),head=node('div',null,'prism-code-head'),pre=node('pre');
   head.append(node('span',block.language),copyButton(block.text,'Copy code'));pre.append(node('code',block.text));box.append(head,pre);target.append(box);continue;
  }
  if(block.type==='list'){const list=node(block.ordered?'ol':'ul');if(block.ordered)list.start=block.start;for(const item of block.items){const li=node('li');appendInline(li,item,sources,options);list.append(li);}target.append(list);continue;}
  if(block.type==='rule'){target.append(node('hr'));continue;}
  if(block.type==='table'){const wrap=node('div',null,'prism-table-wrap'),table=node('table',null,'prism-table'),head=node('thead'),body=node('tbody'),header=node('tr');for(const value of block.headers){const th=node('th');th.scope='col';appendInline(th,value,sources,options);header.append(th);}head.append(header);for(const row of block.rows){const tr=node('tr');for(const value of row){const td=node('td');appendInline(td,value,sources,options);tr.append(td);}body.append(tr);}table.append(head,body);wrap.append(table);target.append(wrap);continue;}
  const n=node(block.type==='heading'?'h'+block.level:block.type==='quote'?'blockquote':'p');appendInline(n,block.text,sources,options);target.append(n);
 }
}
