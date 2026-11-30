// Keep the AI wordmark consistent across dynamically rendered views.
export function brandAI(node){
 node.textContent='AI';
 const name=document.createElement('sup');
 name.className='ai-brand-name';name.textContent='Prism';
 node.append(name);node.classList.add('ai-brand');node.setAttribute('aria-label','AI Prism');
 return node;
}
