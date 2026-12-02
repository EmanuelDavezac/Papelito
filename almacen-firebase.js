/* ============================================================
   PAPELITO - almacén en Firebase (etapa 4)

   Tiene las MISMAS 4 operaciones que usaba app.js desde la etapa 2:
     escuchar(cb), agregar(item), cambiar(id, cambios), borrar(id)
   pero ahora guarda en Firestore y sincroniza en tiempo real.

   Dónde se guarda:  casas/{codigoDeCasa}/items/{idDelItem}
   ============================================================ */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import {
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager,
    collection,
    doc,
    onSnapshot,
    setDoc,
    updateDoc,
    deleteDoc,
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// persistentLocalCache = Firestore guarda una copia en el celu:
// la lista se ve sin señal y lo que anotes se envía solo cuando vuelva internet.
const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// Login anónimo: no hay usuario ni contraseña, pero las reglas
// exigen estar "autenticado", así que entramos como anónimos.
// Se hace una sola vez y todas las operaciones esperan a que termine.
const sesionLista = signInAnonymously(auth);

export function crearAlmacenFirebase(codigoCasa) {
    const items = collection(db, 'casas', codigoCasa, 'items');

    return {
        // cb se llama al instante y después cada vez que alguien cambia algo
        escuchar(cb, alFallar) {
            sesionLista
                .then(() => {
                    onSnapshot(
                        items,
                        (foto) => cb(foto.docs.map((d) => ({ ...d.data(), id: d.id }))),
                        (error) => alFallar && alFallar(error)
                    );
                })
                .catch((error) => alFallar && alFallar(error));
        },

        // No hacemos "await": sin internet la promesa queda pendiente hasta que
        // vuelve la señal, y la pantalla se actualiza igual con el dato local.
        agregar(item) {
            const { id, ...datos } = item;
            sesionLista.then(() => setDoc(doc(items, id), datos)).catch(console.error);
        },
        cambiar(id, cambios) {
            sesionLista.then(() => updateDoc(doc(items, id), cambios)).catch(console.error);
        },
        borrar(id) {
            sesionLista.then(() => deleteDoc(doc(items, id))).catch(console.error);
        },
    };
}
