import {readFile} from 'node:fs/promises';
import ts from 'typescript';
// Load TS/TSX for Node tests without changing the production bundler's imports.
export async function moduleUrl(url,overrides={}){
 let text=await readFile(url,'utf8');
 const imports=[...text.matchAll(/from ['"]([^'"]+)['"]/g)];
 for(const match of imports){const spec=match[1];let replacement=overrides[spec];if(!replacement&&spec.startsWith('.')){const target=new URL(spec,url);if(!/\.[cm]?[jt]sx?$/.test(target.pathname))target.pathname+='.ts';replacement=await moduleUrl(target,overrides);}else if(!replacement)replacement=import.meta.resolve(spec);text=text.replaceAll(`'${spec}'`,`'${replacement}'`).replaceAll(`"${spec}"`,`"${replacement}"`);}
 let js=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 js=js.replace(/from ["']react\/jsx-runtime["']/g,`from '${import.meta.resolve('react/jsx-runtime')}'`);
 return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
}
