'use strict';
function n(c){return String(c||'').replace(/^Execu.*$/gm,'').trim();}
async function m(o){const cs=await o.github.paginate(o.github.rest.issues.listComments,{owner:o.owner,repo:o.repo,issue_number:o.issueNumber,per_page:100});const u=cs.length?cs[cs.length-1].body:o.corpoIssue;if(n(u)===n(o.body))return false;await o.github.rest.issues.createComment({owner:o.owner,repo:o.repo,issue_number:o.issueNumber,body:o.body});return true;}
module.exports={normalizarCorpo:n,comentarSeMudou:m};
