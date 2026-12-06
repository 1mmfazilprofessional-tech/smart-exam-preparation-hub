const AI_WORKER_URL="https://smart-exam-prep-image.1mmfazilprofessional.workers.dev";
const $=s=>document.querySelector(s);
function readSavedThreads(){try{const value=JSON.parse(localStorage.getItem("smartExamPrepThreads")||"[]");return Array.isArray(value)?value.filter(item=>item&&typeof item.id==="string"&&Array.isArray(item.history)):[];}catch(error){console.warn("Saved chat history could not be read; starting with an empty history.",error);return [];}}
let backendReady=false,loading=false,busy=false,activeController=null,history=[],threads=readSavedThreads(),activeId=null;
const systemBase="You are an expert exam-preparation tutor and academic assistant. Do not introduce yourself, describe your purpose, announce that you are an AI, or add generic welcome/filler text. Start immediately with the answer. For academic questions, produce a polished, exam-ready response: use a clear bold title, meaningful section headings, short complete sentences, numbered steps for procedures, and concise bullet points for key facts. Highlight important terms using **bold**. Avoid long unbroken paragraphs and avoid mixing unrelated subjects. Match the requested mark allocation exactly: for 2 marks give a concise definition plus two key points; for 5 marks give a brief introduction/definition, five to seven scoring points with short explanations, and a compact conclusion or example where useful; for 10 marks give a fuller structured answer with introduction, logical subsections, detailed points, relevant example/diagram and conclusion. If marks are not stated, infer an appropriate exam length from the question. Include only relevant content and do not pad. For comparison questions, use a clean table. For numerical problems, show formula, substitution, units and final answer. For programming questions, provide correct runnable code, explain the key logic and show expected output; never claim execution unless actually performed. Use a Mermaid diagram when a flow/process/architecture is best represented as a diagram. Add an educational picture or labelled illustration only when it materially helps understanding or the user explicitly requests one; place visuals after the written answer. Never add an unrelated decorative image. Do not invent facts, citations, APIs or test results; state uncertainty. Solve difficult programming, mathematics, engineering, science, reasoning, writing and design tasks at the requested level. For security tasks, use safe defaults and never expose secrets. For charts, use a fenced chart block containing valid JSON with type, labels and datasets. Never claim to have attached, generated or searched for an image unless the interface actually did so. For flowcharts, workflows, algorithms, system architecture, data structures and step-by-step processes, include a valid Mermaid fenced code block using ```mermaid with a clear top-to-bottom flowchart; keep node labels short, quote labels containing punctuation, use unique node IDs, and avoid unsupported syntax. Explain the diagram briefly before or after it. For comparisons, prefer a Markdown table. For charts, use a ```chart fenced block containing valid JSON with type, labels and datasets. Never put Mermaid source inside an ordinary code block. If the user explicitly asks for an image, generate an image; do not substitute a text diagram. If the user asks for a flowchart, provide a renderable Mermaid flowchart rather than a decorative generated picture. For every response, prioritize correctness, relevance, and professional presentation suitable for faculty review. Follow the requested mark allocation exactly and never invent a mark value. If marks are unspecified, answer at an appropriate college level without unnecessary padding. Use a consistent hierarchy: title, short introduction or definition, logically ordered sections, numbered steps for procedures, concise explanatory bullets, relevant example, and a brief conclusion when useful. For comparison questions, create a complete Markdown table with one header row, one separator row, and the same number of cells in every row; do not add empty columns. For flowcharts, algorithms, processes, and architecture, provide valid Mermaid flowchart syntax with short quoted labels where needed; use sequenceDiagram only when interaction over time is the clearest representation. For charts, provide valid chart JSON matching the application format. Generate or retrieve a relevant educational image only when the question explicitly requests one or the subject materially benefits from a visual; do not claim an image exists unless it is actually returned. For programming, include language-labelled runnable code, explain key logic, and show expected output without claiming execution. For numerical answers, show formula, substitution, units, and final result. For uploaded material, prioritize the supplied content and distinguish source facts from additional explanation. Do not omit important parts of a multi-part question. End with a concise summary or key takeaway when it improves revision value. For complex programming or reasoning questions, show assumptions, a clear solution, edge cases where relevant, and a concise verification checklist; do not claim code was run unless it was actually executed.";
function status(a,b,p){$("#model-status").textContent=a;$("#side-model-status").textContent=a;$("#model-detail").textContent=b||"";$("#side-model-detail").textContent=b||"";if(p!==undefined)$("#model-progress").style.width=Math.max(0,Math.min(100,p))+"%";}
async function connectAIBackend(){
 if(loading)return;
 loading=true;
 status("Connecting to AI service","Automatically checking the hosted study assistant. No local setup is required.",18);
 try{
  const response=await fetch(AI_WORKER_URL+"/health",{cache:"no-store",headers:{Accept:"application/json"}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.ok||data.chatReady===false)throw new Error(data.error||"Hosted AI service is not ready.");
  backendReady=true;
  status("AI service ready","Cloudflare Workers AI · Automatically connected · Works on mobile and desktop",100);
  $("#composer-status").textContent="Cloud AI · Automatically connected";
 }catch(error){
  backendReady=false;
  status("AI service temporarily unavailable",String(error?.message||error).slice(0,150)+" Please try again shortly.",0);
  $("#composer-status").textContent="Cloud AI service unavailable";
  console.warn("Hosted AI health check failed",error);
 }finally{loading=false;}
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function normalizeFormulaText(source){
 let text=String(source||"");
 text=text.replace(/\$\$([\s\S]*?)\$\$/g,"$1").replace(/\$([^\n$]+)\$/g,"$1").replace(/\\\[([\s\S]*?)\\\]/g,"$1").replace(/\\\(([\s\S]*?)\\\)/g,"$1");
 text=text.replace(/\\text\s*\{([^{}]*)\}/g,"$1");
 text=text.replace(/\\xrightarrow\s*\{([^{}]*)\}/g," —($1)→ ").replace(/\\rightarrow/g,"→").replace(/\\to\b/g,"→").replace(/\\times/g,"×").replace(/\\cdot/g,"·");
 const subs={"0":"₀","1":"₁","2":"₂","3":"₃","4":"₄","5":"₅","6":"₆","7":"₇","8":"₈","9":"₉"};
 const sub=n=>String(n).split("").map(ch=>subs[ch]||ch).join("");
 text=text.replace(/([A-Za-z)])\s*\*\s*\{?(\d+)\}?/g,(_,base,n)=>base+sub(n));
 text=text.replace(/([A-Za-z)])\s*_\s*\{?(\d+)\}?/g,(_,base,n)=>base+sub(n));
 return text.replace(/\\left|\\right/g,"").replace(/\\,/g," ").replace(/\\;/g," ").replace(/\\quad/g," ").replace(/\\/g,"").replace(/\$/g,"").replace(/[ \t]{2,}/g," ");
}
function inlineMD(s){return s.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g,'<img alt="$1" src="$2" loading="lazy">').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>').replace(/\*\*(.+?)\*\*/g,"<strong>$1</strong>").replace(/__(.+?)__/g,"<strong>$1</strong>").replace(/\*(.+?)\*/g,"<em>$1</em>").replace(/_(.+?)_/g,"<em>$1</em>").replace(/`([^`]+)`/g,"<code>$1</code>");}
function markdown(src){const code=[];let s=escapeHTML(src).replace(/```([\w+-]*)\n([\s\S]*?)```/g,(_,lang,c)=>{code.push('<pre data-code-lang="'+lang+'"><code>'+c.replace(/\n$/,"")+'</code></pre>');return "§CODE"+(code.length-1)+"§";});s=s.replace(/^\|(.+)\|\s*\n\|[\s:|-]+\|\s*\n((?:\|.*\|\s*\n?)*)/gm,(m,h,rows)=>{const cells=x=>x.split("|").slice(1,-1).map(v=>v.trim());return "<table><thead><tr>"+cells(h).map(v=>"<th>"+inlineMD(v)+"</th>").join("")+"</tr></thead><tbody>"+rows.trim().split("\n").map(r=>"<tr>"+cells(r).map(v=>"<td>"+inlineMD(v)+"</td>").join("")+"</tr>").join("")+"</tbody></table>";});const lines=s.split("\n"),out=[];let para=[],list=null;const flush=()=>{if(para.length){out.push("<p>"+para.map(inlineMD).join("<br>")+"</p>");para=[];}},endList=()=>{if(list){out.push("</"+list+">");list=null;}};for(const line of lines){let m;if((m=line.match(/^\s*([-*+] |\d+\. )(.*)$/))){flush();const tag=/^\s*\d+\./.test(line)?"ol":"ul";if(list!==tag){endList();list=tag;out.push("<"+tag+">");}out.push("<li>"+inlineMD(m[2])+"</li>");}else if((m=line.match(/^(#{1,4})\s+(.+)$/))){flush();endList();const n=m[1].length;out.push("<h"+n+">"+inlineMD(m[2])+"</h"+n+">");}else if(/^&gt;\s?/.test(line)){flush();endList();out.push("<blockquote>"+inlineMD(line.replace(/^&gt;\s?/,""))+"</blockquote>");}else if(!line.trim()){flush();endList();}else{endList();para.push(line);}}flush();endList();return out.join("").replace(/§CODE(\d+)§/g,(_,i)=>code[Number(i)]);}
async function renderVisuals(root){for(const pre of [...root.querySelectorAll("pre[data-code-lang]")]){const lang=pre.dataset.codeLang,source=pre.querySelector("code")?.textContent||"";if(lang==="mermaid"){try{const {default:mermaid}=await import("https://esm.sh/mermaid@11");mermaid.initialize({startOnLoad:false,securityLevel:"strict",theme:"base",themeVariables:{fontFamily:"DM Sans, Arial, sans-serif",primaryColor:"#eaf4ff",primaryTextColor:"#18324b",primaryBorderColor:"#2878d7",lineColor:"#438acb",secondaryColor:"#f2f7fc",tertiaryColor:"#ffffff",clusterBkg:"#f4f8fd",clusterBorder:"#9fc7e8",edgeLabelBackground:"#ffffff"},flowchart:{curve:"basis",htmlLabels:true,useMaxWidth:true},sequence:{showSequenceNumbers:true}});const result=await mermaid.render("diagram"+Date.now()+Math.random().toString(36).slice(2),source);const box=document.createElement("div");box.className="rendered-diagram";box.innerHTML=result.svg;pre.replaceWith(box);}catch(e){console.warn("Diagram render failed",e);}}else if(lang==="chart"){try{const cfg=JSON.parse(source);const {Chart}=await import("https://esm.sh/chart.js/auto");const wrap=document.createElement("div");wrap.className="rendered-chart";const canvas=document.createElement("canvas");wrap.append(canvas);pre.replaceWith(wrap);new Chart(canvas,{type:cfg.type||"bar",data:{labels:cfg.labels||[],datasets:cfg.datasets||[]},options:{responsive:true,maintainAspectRatio:true}});}catch(e){console.warn("Chart render failed",e);}}}}
function addMessage(role,text,render=true){const row=document.createElement("article");row.className="message"+(role==="user"?" user":"");if(role!=="user"){const av=document.createElement("div");av.className="message-avatar";av.textContent="✳";row.append(av);}const body=document.createElement("div");body.className="message-content";body.innerHTML=role==="user"?escapeHTML(text).replace(/\n/g,"<br>"):(render?markdown(text):'<span class="typing">Thinking…</span>');row.append(body);$("#messages").append(row);$("#conversation").scrollTop=$("#conversation").scrollHeight;return body;}
function addFeedback(body,message){const row=body.parentElement,tools=document.createElement("div");tools.className="message-feedback";tools.setAttribute("aria-label","Rate this answer");for(const [value,label,glyph] of [["up","Helpful","👍"],["down","Not helpful","👎"]]){const button=document.createElement("button");button.type="button";button.className="feedback-btn"+(message.feedback===value?" selected":"");button.textContent=glyph;button.title=label;button.setAttribute("aria-label",label);button.setAttribute("aria-pressed",String(message.feedback===value));button.addEventListener("click",()=>{message.feedback=message.feedback===value?null:value;tools.querySelectorAll("button").forEach(b=>{const active=(b===button&&message.feedback===value);b.classList.toggle("selected",active);b.setAttribute("aria-pressed",String(active));});persistThread();});tools.append(button);}row.append(tools);}
function deleteThread(id){const target=threads.find(t=>t.id===id);if(!target||!confirm("Delete this conversation from your history? This cannot be undone."))return;threads=threads.filter(t=>t.id!==id);localStorage.setItem("smartExamPrepThreads",JSON.stringify(threads));if(activeId===id){history=[];activeId=null;$("#messages").innerHTML="";$("#welcome").style.display="block";}renderThreadList();}
function clearAllHistory(){if(!threads.length){alert("There are no saved conversations to delete.");return;}if(!confirm("Delete ALL saved conversations? This cannot be undone."))return;threads=[];history=[];activeId=null;localStorage.removeItem("smartExamPrepThreads");$("#messages").innerHTML="";$("#welcome").style.display="block";renderThreadList();}
async function showConversation(){ $("#welcome").style.display=history.length?"none":"block";$("#messages").innerHTML="";for(const m of history){const body=addMessage(m.role,m.content);if(m.role==="assistant"){await renderVisuals(body);addFeedback(body,m);}}renderThreadList();}
function persistThread(){if(!history.length)return;const title=(history.find(m=>m.role==="user")?.content||"New chat").slice(0,52);const item={id:activeId||String(Date.now()),title,history:history.slice(-30),updated:Date.now()};activeId=item.id;const idx=threads.findIndex(t=>t.id===item.id);if(idx>=0)threads[idx]=item;else threads.unshift(item);threads=threads.slice(0,30);try{localStorage.setItem("smartExamPrepThreads",JSON.stringify(threads));}catch(error){console.warn("Could not save chat history in this browser.",error);}renderThreadList();}
function renderThreadList(){const root=$("#chat-list");root.innerHTML="";threads.forEach(t=>{const item=document.createElement("div");item.className="history-row";const b=document.createElement("button");b.type="button";b.className="chat-history-item"+(t.id===activeId?" active":"");b.textContent=t.title;b.title=t.title;b.onclick=()=>{activeId=t.id;history=t.history.slice();showConversation();};const del=document.createElement("button");del.type="button";del.className="history-delete";del.textContent="×";del.title="Delete conversation";del.setAttribute("aria-label","Delete "+t.title);del.onclick=e=>{e.stopPropagation();deleteThread(t.id);};item.append(b,del);root.append(item);});}
function newChat(){history=[];activeId=null;$("#messages").innerHTML="";$("#welcome").style.display="block";renderThreadList();$("#chat-input").focus();}
function promptConfig(){const level=$("#answer-level").value,style=$("#answer-style").value;const l={auto:"Infer the appropriate level from the question.",school:"Use simple school-level language.",college:"Use accurate college/university-level depth.",professional:"Use professional and advanced technical depth."}[level];const st={detailed:"Be thorough and well structured.",concise:"Be concise but complete.",step:"Explain in ordered steps.",technical:"Go deep into technical detail, assumptions and edge cases."}[style];return l+" "+st;}

function shouldGenerateEducationalVisual(question,answer){
 const q=String(question||"").toLowerCase();
 // Generate raster illustrations for visual subjects; keep flowcharts and technical diagrams in Mermaid.
 const explicitImage=/\b(create|generate|draw|make|design|produce)\b[\s\S]{0,70}\b(image|picture|photo|illustration|artwork)\b/i.test(question)
  ||/\b(image|picture|photo|illustration|artwork)\b[\s\S]{0,45}\b(of|for|showing|about)\b/i.test(question);
 if(explicitImage)return true;
 const illustrationTopics=/\b(anatomy|human body|cell structure|plant structure|solar system|water cycle|photosynthesis|respiratory system|human heart|brain structure|earth layers|volcano|ecosystem|animal cell|plant cell)\b/i;
 return illustrationTopics.test(q);
}
function classifyVisualRequest(q){
 const text=String(q||"").trim();
 // Keep requested flowcharts as Mermaid; do not turn process diagrams into pictures.
 if(/\b(flowchart|flow chart|process flow|workflow diagram)\b/i.test(text))return null;
 const explicitGenerate=/\b(create|generate|draw|make|design|produce)\b[\s\S]{0,70}\b(image|picture|photo|illustration|artwork)\b/i.test(text)
  ||/\b(i want|i need|please make|please create|please generate)\b[\s\S]{0,50}\b(an? )?(image|picture|photo|illustration)\b/i.test(text);
 const labelledDiagram=/\b(labelled|labeled)\s+diagram\b/i.test(text)
  ||/\bdiagram\b[\s\S]{0,45}\b(of|for|showing)\b/i.test(text)
  ||/\b(with|include|including)\s+(?:a\s+)?(?:neat\s+)?diagram\b/i.test(text);
 if(explicitGenerate||labelledDiagram)return {mode:"generate",query:text};
 const explicitSearch=/\b(show|find|search(?:\s+for)?|fetch|browse)\b[\s\S]{0,55}\b(images?|pictures?|photos?)\b/i.test(text)
  ||/\b(reference|real|existing)\s+(images?|pictures?|photos?)\b/i.test(text);
 if(explicitSearch)return {mode:"search",query:text.replace(/\b(show|find|search(?:\s+for)?|fetch|browse|me|reference|real|existing|images?|pictures?|photos?|of|for|about)\b/gi," ").replace(/[?!.,]/g," ").replace(/\s+/g," ").trim()||text};
 return null;
}
async function appendImageSearch(body,query){
 const section=document.createElement("section");
 section.className="image-search-results";
 const heading=document.createElement("h3");
 heading.textContent="Reference images";
 const note=document.createElement("p");
 note.className="image-search-note";
 note.textContent="Real reference images from Wikimedia Commons. Open an image source for details and licensing.";
 section.append(heading,note);
 const grid=document.createElement("div");grid.className="image-result-grid";section.append(grid);
 body.append(section);
 try{
  const params=new URLSearchParams({action:"query",generator:"search",gsrsearch:query,gsrnamespace:"6",gsrlimit:"6",prop:"imageinfo",iiprop:"url",iiurlwidth:"720",format:"json",origin:"*"});
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),20000);
  let response;
  try{response=await fetch("https://commons.wikimedia.org/w/api.php?"+params.toString(),{signal:controller.signal,headers:{Accept:"application/json"}});}
  finally{clearTimeout(timer);}
  if(!response.ok)throw new Error("Image search returned HTTP "+response.status);
  const data=await response.json();
  const pages=Object.values(data.query?.pages||{}).filter(p=>p.imageinfo?.[0]?.thumburl||p.imageinfo?.[0]?.url).slice(0,6);
  if(!pages.length){note.textContent="No matching reference images were found. Try a more specific subject.";return;}
  for(const page of pages){
   const info=page.imageinfo[0],card=document.createElement("a");
   card.className="image-result-card";card.href=info.descriptionurl||info.url||"#";card.target="_blank";card.rel="noopener noreferrer";
   const img=document.createElement("img");img.src=info.thumburl||info.url;img.alt=String(page.title||"Reference image").replace(/^File:/,"");img.loading="lazy";img.referrerPolicy="no-referrer";
   const caption=document.createElement("span");caption.textContent=String(page.title||"Reference image").replace(/^File:/,"").replace(/_/g," ");
   card.append(img,caption);grid.append(card);
  }
 }catch(error){
  note.textContent="Image search could not be completed. Check your internet connection and try again.";
  console.warn("Wikimedia image search failed",error);
 }
}
async function appendImageGenerationNotice(body,prompt){
 const section=document.createElement("section");section.className="image-generation-results";
 const heading=document.createElement("h3");heading.textContent="Original AI image generation";
 const note=document.createElement("p");note.className="image-search-note";note.textContent="Prompt: "+String(prompt||"").slice(0,260);
 const status=document.createElement("p");status.className="image-generation-notice";
 section.append(heading,note,status);body.append(section);
 const frame=document.createElement("div");frame.className="generated-image-frame";frame.textContent="Generating your image…";section.append(frame);
 const actions=document.createElement("div");actions.className="generated-image-actions";section.append(actions);
 try{
  const response=await fetch(AI_WORKER_URL+"/image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt:(/\\b(labelled|labeled)\\s+diagram\\b|\\bdiagram\\b/i.test(prompt)?"Create a scientifically accurate, realistic textbook-quality educational illustration for this request: ":"")+String(prompt||"").slice(0,1050)}),signal:activeController?.signal});
  if(!response.ok){const contentType=response.headers.get("content-type")||"";let detail="";if(contentType.includes("application/json")){const data=await response.json().catch(()=>({}));detail=data.error||"";}else detail=(await response.text().catch(()=> "")).slice(0,180);throw new Error("Image service returned HTTP "+response.status+(detail?": "+detail:""));}
  const blob=await response.blob();if(!blob.type.startsWith("image/"))throw new Error("Image service returned an invalid image.");
  const objectUrl=URL.createObjectURL(blob),img=document.createElement("img");img.alt="AI-generated image: "+String(prompt||"").slice(0,180);img.src=objectUrl;frame.replaceChildren(img);
  const save=document.createElement("a");save.href=objectUrl;save.download="smart-exam-prep-generated-image.jpg";save.textContent="Save image";actions.append(save);
  status.textContent="Image generated successfully with Cloudflare Workers AI.";
 }catch(error){frame.textContent=error?.name==="AbortError"?"Image generation stopped.":"Could not generate image: "+String(error?.message||error);status.textContent="The hosted image service may be busy or its daily free allowance may be exhausted.";console.warn("Cloudflare image generation failed",error);}
}


let speechRecognition=null,voiceListening=false,pendingVoiceSubmit=false;
function setVoiceStatus(message){
 const el=$("#composer-status");
 if(el)el.textContent=message;
}
function toggleVoiceInput(){
 const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 const button=$("#voice-input-btn"),input=$("#chat-input");
 if(!SpeechRecognition){
  setVoiceStatus("Voice input is not supported in this browser. Try Microsoft Edge or Google Chrome.");
  return;
 }
 if(voiceListening){
  speechRecognition?.stop();
  return;
 }
 const recognition=new SpeechRecognition();
 speechRecognition=recognition;
 recognition.lang="en-IN";
 recognition.continuous=true;
 recognition.interimResults=true;
 recognition.maxAlternatives=1;
 const startingText=input.value.trim();
 let finalTranscript="";
 recognition.onstart=()=>{
  voiceListening=true;
  button.classList.add("listening");
  button.textContent="■";
  button.setAttribute("aria-label","Stop voice input");
  button.title="Stop voice input";
  setVoiceStatus("Listening… speak your question");
 };
 recognition.onresult=(event)=>{
  let interim="";
  finalTranscript="";
  for(let i=0;i<event.results.length;i++){
   const transcript=event.results[i][0]?.transcript||"";
   if(event.results[i].isFinal)finalTranscript+=transcript+" ";
   else interim+=transcript;
  }
  input.value=[startingText,finalTranscript.trim(),interim.trim()].filter(Boolean).join(" ");
  input.style.height="auto";
  input.style.height=Math.min(input.scrollHeight,160)+"px";
 };
 recognition.onerror=(event)=>{
  const messages={
   "not-allowed":"Microphone permission blocked. Allow microphone access for this site.",
   "service-not-allowed":"Browser speech service is unavailable.",
   "no-speech":"No speech detected. Tap the mic and try again.",
   "audio-capture":"No microphone was detected."
  };
  setVoiceStatus(messages[event.error]||("Voice input error: "+event.error));
 };
 recognition.onend=()=>{
  voiceListening=false;
  button.classList.remove("listening");
  button.textContent="🎤";
  button.setAttribute("aria-label","Start voice input");
  button.title="Speak your question";
  if(input.value.trim())setVoiceStatus("Speech added to your message · Review and press Send");
  else setVoiceStatus("Voice input stopped");
  speechRecognition=null;
  if(pendingVoiceSubmit){pendingVoiceSubmit=false;$("#chat-form").requestSubmit();}
 };
 try{recognition.start();}
 catch(error){setVoiceStatus("Could not start microphone. Please try again.");}
}


let pendingFiles=[];
const MAX_UPLOAD_BYTES=12*1024*1024;
function updateAttachmentList(){
 const root=$("#attachment-list"),status=$("#attachment-status");
 root.innerHTML="";
 root.hidden=!pendingFiles.length;
 pendingFiles.forEach((file,index)=>{
  const chip=document.createElement("span");chip.className="attachment-chip";
  const name=document.createElement("span");name.textContent=file.name;
  const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Remove "+file.name);
  remove.addEventListener("click",()=>{pendingFiles.splice(index,1);updateAttachmentList();});
  chip.append(name,remove);root.append(chip);
 });
 if(status)status.textContent=pendingFiles.length?pendingFiles.length+" file(s) ready · Text extraction happens when you send":"";
}
function addSelectedFiles(fileList){
 const incoming=[...fileList];
 for(const file of incoming){
  if(file.size>MAX_UPLOAD_BYTES){addMessage("assistant",file.name+" is larger than 12 MB. Please choose a smaller file.");continue;}
  if(pendingFiles.length>=5){addMessage("assistant","You can attach up to 5 files per message.");break;}
  if(!pendingFiles.some(x=>x.name===file.name&&x.size===file.size))pendingFiles.push(file);
 }
 updateAttachmentList();
}
async function extractUpload(file){
 const type=file.type||"";
 if(type==="text/plain"||/\.(txt|md|csv)$/i.test(file.name)){
  return {name:file.name,text:await file.text()};
 }
 if(type==="application/pdf"||/\.pdf$/i.test(file.name)){
  const pdfjs=await import("https://esm.sh/pdfjs-dist@4.10.38/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
  const pages=[];
  for(let i=1;i<=Math.min(pdf.numPages,60);i++){
   const page=await pdf.getPage(i),content=await page.getTextContent();
   pages.push("[Page "+i+"] "+content.items.map(x=>x.str||"").join(" "));
  }
  return {name:file.name,text:pages.join("\n").slice(0,16000)};
 }
 if(/\.docx$/i.test(file.name)||type==="application/vnd.openxmlformats-officedocument.wordprocessingml.document"){
  const mammoth=await import("https://esm.sh/mammoth@1.9.0");
  const result=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});
  return {name:file.name,text:result.value.slice(0,16000)};
 }
 if(type.startsWith("image/")){
  const Tesseract=await import("https://esm.sh/tesseract.js@5");
  const result=await Tesseract.recognize(file,"eng",{logger:m=>{if(m.status==="recognizing text")$("#attachment-status").textContent="Reading "+file.name+" · "+Math.round((m.progress||0)*100)+"%";}});
  return {name:file.name,text:(result.data.text||"").slice(0,12000),ocr:true};
 }
 throw new Error("Unsupported file type. Use PDF, DOCX, TXT, MD, CSV, JPG or PNG.");
}
async function extractPendingFiles(){
 const files=pendingFiles.slice(),parts=[];let remaining=24000;
 for(const file of files){
  $("#attachment-status").textContent="Reading "+file.name+"…";
  const item=await extractUpload(file);
  if(!item.text.trim())parts.push("[Attachment: "+item.name+"] No selectable text was extracted. "+(item.ocr?"The image OCR could not read clear text.":"This may be a scanned PDF; upload page images or a text-based PDF."));
  else{const text=item.text.slice(0,remaining);parts.push("[Attachment: "+item.name+(item.ocr?" · OCR text extracted":"")+"]\n"+text+(text.length<item.text.length?"\n[Further extracted text omitted to keep the request within the model context limit.]":""));remaining=Math.max(0,remaining-text.length);}
 }
 pendingFiles=[];updateAttachmentList();
 return "\n\n--- ATTACHED FILE CONTENT ---\n"+parts.join("\n\n")+"\n--- END ATTACHED FILE CONTENT ---";
}

async function sendMessage(q){
 if(busy)return;
 if(q.length>30000){addMessage("assistant","This message and its attachments are too large. Please shorten the question or attach fewer pages.");return;}
 busy=true;activeController=new AbortController();$("#send-btn").disabled=true;$("#stop-btn").hidden=false;
 history.push({role:"user",content:q});addMessage("user",q);$("#welcome").style.display="none";
 const body=addMessage("assistant","",false);
 try{
  const recent=history.slice(-6).map(m=>({...m,content:m.content.slice(m.content.includes("--- ATTACHED FILE CONTENT ---")?18000:1500)}));
  const systemMessage={role:"system",content:systemBase+" "+promptConfig()+" FORMULA FORMATTING: Write formulas in clean plain text with Unicode subscripts (example: 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂). Never use dollar-sign math delimiters, raw LaTeX, backslash commands, or asterisks/underscores for formula indices. STRICT RELEVANCE RULES: Answer the exact latest user question only. Do not change the subject, invent a syllabus, add unrelated topics, or append generic content. If the user names a subject, stay within it. If an essential syllabus detail is missing, state the assumption briefly. Study planner requests must return a complete day-by-day timetable; quiz requests must return a complete quiz with answer key and explanations; flashcard requests must return a useful numbered deck; topic-teaching requests must teach the named topic with examples and recap. Do not generate or suggest images unless the user explicitly asks for an image. For diagrams, use Mermaid only when it directly explains the asked topic."};
  const conversationMessages=recent;
  const lastUser=[...conversationMessages].reverse().find(m=>m.role==="user");
  if(!lastUser||lastUser.content.trim()!==q.trim())conversationMessages.push({role:"user",content:q});
  const messages=[systemMessage,...conversationMessages];
  const timer=setTimeout(()=>activeController?.abort(),600000);
  let response;
  try{
   response=await fetch(AI_WORKER_URL+"/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages,question:q,prompt:q}),signal:activeController.signal});
  }finally{clearTimeout(timer);}
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.error||data.detail||("Hosted AI request failed (HTTP "+response.status+")."));
  let answer=String(data.response||data.result?.response||"");
  answer=normalizeFormulaText(answer);
  if(activeController.signal.aborted)throw new DOMException("Generation stopped.","AbortError");
  if(!answer.trim())answer="I couldn't produce an answer. Please try again.";
  body.innerHTML=markdown(answer);
  const visualRequest=classifyVisualRequest(q);
  if(visualRequest?.mode==="search")await appendImageSearch(body,visualRequest.query);
  if(visualRequest?.mode==="generate")await appendImageGenerationNotice(body,visualRequest.query);
  
  await renderVisuals(body);
  const assistantMessage={role:"assistant",content:answer,feedback:null};history.push(assistantMessage);addFeedback(body,assistantMessage);persistThread();
 }catch(e){
  console.error(e);
  if(e?.name==="AbortError")body.innerHTML="<p>The request was stopped or exceeded the 10-minute response limit. Your question is still available; please retry or shorten it.</p>";
  else body.innerHTML="<p>Generation failed: "+escapeHTML(e.message||String(e))+"</p><p>Your question is still available to resend. The hosted AI service may be temporarily unavailable, both configured models may have failed, or the account usage limit may have been reached. The service will show a specific error when available.</p>";
  history.pop();
 }finally{
  busy=false;activeController=null;$("#send-btn").disabled=false;$("#stop-btn").hidden=true;$("#chat-input").focus();
 }
}
$("#clear-history").addEventListener("click",clearAllHistory);$("#voice-input-btn").addEventListener("click",toggleVoiceInput);$("#stop-btn").addEventListener("click",()=>activeController?.abort());$("#chat-form").addEventListener("submit",async e=>{e.preventDefault();if(voiceListening){pendingVoiceSubmit=true;speechRecognition?.stop();return;}const input=$("#chat-input");let q=input.value.trim();if(!q&&!pendingFiles.length)return;if(q.length>30000){addMessage("assistant","Please keep your question and extracted attachments under 30,000 characters.");return;}const submit=$("#send-btn");submit.disabled=true;try{if(pendingFiles.length){q=(q||"Please analyze the attached study material and help me understand it.")+await extractPendingFiles();}if(q.length>30000){addMessage("assistant","The combined question and attachments exceed the 30,000-character limit. Please attach fewer pages or files.");return;}input.value="";input.style.height="auto";$("#attachment-status").textContent="";sendMessage(q);}catch(error){$("#attachment-status").textContent="Could not read attachment: "+String(error.message||error).slice(0,140);submit.disabled=false;}});$("#attach-file-btn").addEventListener("click",()=>$("#file-input").click());$("#camera-input-btn").addEventListener("click",()=>$("#camera-input").click());$("#file-input").addEventListener("change",e=>{addSelectedFiles(e.target.files);e.target.value="";});$("#camera-input").addEventListener("change",e=>{addSelectedFiles(e.target.files);e.target.value="";});$("#chat-input").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("#chat-form").requestSubmit();}});$("#chat-input").addEventListener("input",e=>{e.target.style.height="auto";e.target.style.height=Math.min(e.target.scrollHeight,160)+"px";});$("#new-chat").onclick=newChat;$("#clear-chat").onclick=newChat;$("#settings-toggle").onclick=()=>{$("#settings-panel").hidden=!$("#settings-panel").hidden;};$("#mobile-menu").onclick=()=>document.body.classList.toggle("menu-open");document.querySelectorAll(".suggestion").forEach(b=>b.onclick=()=>{$("#chat-input").value=b.textContent;$("#chat-form").requestSubmit();});document.querySelectorAll(".study-action").forEach(b=>b.addEventListener("click",()=>{$("#chat-input").value=b.dataset.prompt;$("#chat-form").requestSubmit();}));renderThreadList();
connectAIBackend();
