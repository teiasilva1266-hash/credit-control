import {getChatGPTUser} from './chatgpt-auth';
import {redirect} from 'next/navigation';
import CreditApp from './ui';
export const dynamic='force-dynamic';
export default async function Page(){const user=await getChatGPTUser();if(!user)redirect('/entrar');return <CreditApp name={user.displayName} email={user.email}/>;}
