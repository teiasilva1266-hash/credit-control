import './globals.css';
import {ErrorCapture,ScreenBoundary} from './error-monitor';
export const metadata={title:'Credit Control • Gestão de Crédito',description:'Clientes, empréstimos e cobranças em um só lugar.',icons:{icon:'/icon.svg',apple:'/icon-192.png'}};
export const viewport={themeColor:'#102c38'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="pt-BR"><head><link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials"/></head><body><ErrorCapture/><ScreenBoundary>{children}</ScreenBoundary></body></html>}
