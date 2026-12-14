import adidasLogo from '../../assets/brands/adidas.png';
import amazonLogo from '../../assets/brands/amazon.png';
import appleLogo from '../../assets/brands/apple.png';
import bigbasketLogo from '../../assets/brands/bigbasket.png';
import blinkitLogo from '../../assets/brands/blinkit.png';
import bookmyshowLogo from '../../assets/brands/bookmyshow.png';
import cleartripLogo from '../../assets/brands/cleartrip.png';
import cromaLogo from '../../assets/brands/croma.png';
import decathlonLogo from '../../assets/brands/decathlon.png';
import dominoSLogo from '../../assets/brands/domino-s.png';
import fabindiaLogo from '../../assets/brands/fabindia.png';
import firstcryLogo from '../../assets/brands/firstcry.png';
import flipkartLogo from '../../assets/brands/flipkart.png';
import googlePlayLogo from '../../assets/brands/google-play.png';
import hMLogo from '../../assets/brands/h-m.png';
import hamleysLogo from '../../assets/brands/hamleys.png';
import ikeaLogo from '../../assets/brands/ikea.png';
import jiomartLogo from '../../assets/brands/jiomart.png';
import joyalukkasLogo from '../../assets/brands/joyalukkas.png';
import kfcLogo from '../../assets/brands/kfc.png';
import lenskartLogo from '../../assets/brands/lenskart.png';
import lifestyleLogo from '../../assets/brands/lifestyle.png';
import makemytripLogo from '../../assets/brands/makemytrip.png';
import marksSpencerLogo from '../../assets/brands/marks-spencer.png';
import maxFashionLogo from '../../assets/brands/max-fashion.png';
import mcdonaldSLogo from '../../assets/brands/mcdonald-s.png';
import meeshoLogo from '../../assets/brands/meesho.png';
import myntraLogo from '../../assets/brands/myntra.png';
import nikeLogo from '../../assets/brands/nike.png';
import nykaaLogo from '../../assets/brands/nykaa.png';
import olaLogo from '../../assets/brands/ola.png';
import oneplusLogo from '../../assets/brands/oneplus.png';
import paytmLogo from '../../assets/brands/paytm.png';
import pepperfryLogo from '../../assets/brands/pepperfry.png';
import phonepeLogo from '../../assets/brands/phonepe.png';
import pizzaHutLogo from '../../assets/brands/pizza-hut.png';
import pumaLogo from '../../assets/brands/puma.png';
import purplleLogo from '../../assets/brands/purplle.png';
import pvrInoxLogo from '../../assets/brands/pvr-inox.png';
import relianceTrendsLogo from '../../assets/brands/reliance-trends.png';
import samsungLogo from '../../assets/brands/samsung.png';
import shoppersStopLogo from '../../assets/brands/shoppers-stop.png';
import snapdealLogo from '../../assets/brands/snapdeal.png';
import starbucksLogo from '../../assets/brands/starbucks.png';
import swiggyLogo from '../../assets/brands/swiggy.png';
import tajLogo from '../../assets/brands/taj.png';
import tanishqLogo from '../../assets/brands/tanishq.png';
import tataCliqLogo from '../../assets/brands/tata-cliq.png';
import tataNeuLogo from '../../assets/brands/tata-neu.png';
import titanLogo from '../../assets/brands/titan.png';
import uberLogo from '../../assets/brands/uber.png';
import uniqloLogo from '../../assets/brands/uniqlo.png';
import urbanCompanyLogo from '../../assets/brands/urban-company.png';
import yatraLogo from '../../assets/brands/yatra.png';
import zaraLogo from '../../assets/brands/zara.png';
import zeptoLogo from '../../assets/brands/zepto.png';
import zomatoLogo from '../../assets/brands/zomato.png';

import type { ImageSourcePropType } from 'react-native';

import { builtinBrandId, catalogBrand } from '@/data/gift-brand-catalog';

/**
 * Logos of the built-in gift card brands, by built-in brand id (see assets/brands). Trademarks of
 * the brands, fetched once into the repo and bundled for this private family app only. The Amazon
 * variants share Amazon's. Brands without one (and custom brands) keep their letter tile.
 */
const LOGOS: Record<string, ImageSourcePropType | undefined> = {
  'gb-amazon': amazonLogo,
  'gb-amazon-pay': amazonLogo,
  'gb-amazon-shopping-voucher': amazonLogo,
  'gb-amazon-fresh': amazonLogo,
  'gb-amazon-gold': amazonLogo,
  'gb-flipkart': flipkartLogo,
  'gb-myntra': myntraLogo,
  'gb-nykaa': nykaaLogo,
  'gb-tata-cliq': tataCliqLogo,
  'gb-meesho': meeshoLogo,
  'gb-snapdeal': snapdealLogo,
  'gb-jiomart': jiomartLogo,
  'gb-tata-neu': tataNeuLogo,
  'gb-croma': cromaLogo,
  'gb-samsung': samsungLogo,
  'gb-apple': appleLogo,
  'gb-google-play': googlePlayLogo,
  'gb-oneplus': oneplusLogo,
  'gb-shoppers-stop': shoppersStopLogo,
  'gb-lifestyle': lifestyleLogo,
  'gb-max-fashion': maxFashionLogo,
  'gb-reliance-trends': relianceTrendsLogo,
  'gb-fabindia': fabindiaLogo,
  'gb-h-m': hMLogo,
  'gb-zara': zaraLogo,
  'gb-uniqlo': uniqloLogo,
  'gb-marks-spencer': marksSpencerLogo,
  'gb-nike': nikeLogo,
  'gb-adidas': adidasLogo,
  'gb-puma': pumaLogo,
  'gb-decathlon': decathlonLogo,
  'gb-purplle': purplleLogo,
  'gb-lenskart': lenskartLogo,
  'gb-titan': titanLogo,
  'gb-tanishq': tanishqLogo,
  'gb-joyalukkas': joyalukkasLogo,
  'gb-ikea': ikeaLogo,
  'gb-pepperfry': pepperfryLogo,
  'gb-urban-company': urbanCompanyLogo,
  'gb-firstcry': firstcryLogo,
  'gb-hamleys': hamleysLogo,
  'gb-swiggy': swiggyLogo,
  'gb-zomato': zomatoLogo,
  'gb-blinkit': blinkitLogo,
  'gb-zepto': zeptoLogo,
  'gb-bigbasket': bigbasketLogo,
  'gb-starbucks': starbucksLogo,
  'gb-domino-s': dominoSLogo,
  'gb-mcdonald-s': mcdonaldSLogo,
  'gb-kfc': kfcLogo,
  'gb-pizza-hut': pizzaHutLogo,
  'gb-makemytrip': makemytripLogo,
  'gb-cleartrip': cleartripLogo,
  'gb-yatra': yatraLogo,
  'gb-uber': uberLogo,
  'gb-ola': olaLogo,
  'gb-pvr-inox': pvrInoxLogo,
  'gb-bookmyshow': bookmyshowLogo,
  'gb-taj': tajLogo,
  'gb-paytm': paytmLogo,
  'gb-phonepe': phonepeLogo,
};

export function brandLogo(brand: string): ImageSourcePropType | undefined {
  const built = catalogBrand(brand);
  return built ? LOGOS[builtinBrandId(built.name)] : undefined;
}
