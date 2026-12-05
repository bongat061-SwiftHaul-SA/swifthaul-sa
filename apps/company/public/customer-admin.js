(() => {
  const root=document.querySelector('body[data-app="company"] #workspace .page');
  if(!root)return;
  const panel=document.createElement('section');
  panel.id='customer-management';panel.className='panel';panel.hidden=true;
  panel.innerHTML='<h2>Customer directory</h2><p class="subtle">Registered Customer accounts, sourced from verified account profiles. Contact details are visible only to authorised Company Admin accounts.</p><div class="customer-directory-toolbar"><input id="customer-directory-search" type="search" maxlength="100" placeholder="Search name, email, phone or city" aria-label="Search customers"><button type="button" id="customer-directory-refresh">Refresh customers</button></div><p id="customer-directory-status" role="status" aria-live="polite">Sign in as a Company Admin to view customers.</p><div id="customer-directory-list" class="customer-directory-list"></div><button type="button" id="customer-directory-more" hidden>Load more customers</button>';
  root.append(panel);
  const search=panel.querySelector('#customer-directory-search'),status=panel.querySelector('#customer-directory-status'),list=panel.querySelector('#customer-directory-list'),more=panel.querySelector('#customer-directory-more');
  let active=false,page=0,request=0,timer=null;
  async function load(reset=true){
    if(!active)return;
    if(reset){page=0;list.replaceChildren();}
    const seq=++request;status.textContent='Loading Customer accounts…';
    try{
      const api=window.swiftHaulSupabase;if(!api)throw new Error('Secure administrator connection is unavailable.');
      const {data,error}=await api.functions.invoke('company-customer-directory',{method:'GET',headers:{'x-search':search.value.trim(),'x-page':String(page)}});
      if(error)throw new Error(data?.error||error.message||'Customer directory could not be loaded.');
      if(data?.error)throw new Error(data.error);
      if(seq!==request)return;
      const rows=data?.customers||[];
      if(!rows.length&&page===0){status.textContent='No registered Customer accounts found.';more.hidden=true;return;}
      rows.forEach(row=>{
        const card=document.createElement('article');card.className='customer-directory-card';
        const heading=document.createElement('div');heading.className='customer-directory-heading';
        const name=document.createElement('strong');name.textContent=row.name||'Customer';
        const badge=document.createElement('span');badge.className='notification-status';badge.textContent=String(row.status||'unknown').replaceAll('_',' ');
        heading.append(name,badge);
        const email=document.createElement('p');email.textContent='Email: '+(row.email||'Not available')+(row.email_confirmed?' · Confirmed':' · Not confirmed');
        const phone=document.createElement('p');phone.textContent='Phone: '+(row.phone||'Not supplied');
        const location=document.createElement('p');const place=[row.city,row.province].filter(Boolean).join(', ');location.textContent='Location: '+(place||'Not supplied');
        const created=document.createElement('p');created.textContent='Registered: '+(row.created_at?new Date(row.created_at).toLocaleString():'Not available');
        const id=document.createElement('p');id.className='customer-directory-id';id.textContent='Account ID: '+row.id;
        card.append(heading,email,phone,location,created,id);list.append(card);
      });
      status.textContent=(page*50+rows.length)+' Customer account(s) loaded.';
      more.hidden=!data?.has_more;
    }catch(error){if(seq===request)status.textContent=error.message;}
  }
  function debounce(){clearTimeout(timer);timer=setTimeout(()=>load(true),250);}
  search.addEventListener('input',debounce);
  panel.querySelector('#customer-directory-refresh').addEventListener('click',()=>load(true));
  more.addEventListener('click',()=>{page++;load(false);});
  let currentRole='';
  async function ensureAdminSession(){
    if(active)return true;
    const api=window.swiftHaulSupabase;
    if(!api)return false;
    const {data:{session}}=await api.auth.getSession();
    if(!session?.access_token)return false;
    const {data,error}=await api.functions.invoke('account-me',{method:'GET',headers:{Authorization:'Bearer '+session.access_token}});
    if(error||!['admin','company_admin'].includes(data?.user?.role))return false;
    currentRole=data.user.role;active=true;return true;
  }
  document.addEventListener('account-ready',event=>{currentRole=event.detail?.role||'';active=['admin','company_admin'].includes(currentRole);if(active)load(true);else status.textContent='Only Company Admin accounts can view Customer records.';});
  document.addEventListener('account-cleared',()=>{active=false;currentRole='';request++;list.replaceChildren();status.textContent='';});
  root.querySelector('.section-links')?.addEventListener('click',async event=>{
    const link=event.target.closest('a[data-page="customers"]');if(!link)return;
    if(!await ensureAdminSession()){status.textContent='Sign in with an authorised Company Admin account to load Customer records.';return;}
    load(true);
  });
  window.swiftHaulCustomerDirectory={refresh:async()=>{if(await ensureAdminSession())load(true);else status.textContent='Sign in with an authorised Company Admin account to load Customer records.';}};
})();