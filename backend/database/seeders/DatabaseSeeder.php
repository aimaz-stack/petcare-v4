<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $especies = [
            'perro' => 'Perro',
            'gato' => 'Gato',
            'conejo' => 'Conejo',
            'ave' => 'Ave',
            'roedor' => 'Roedor',
            'reptil' => 'Reptil',
            'otra' => 'Otra',
        ];
        foreach ($especies as $codigo => $nombre) {
            DB::table('especies')->updateOrInsert(['codigo' => $codigo], ['nombre' => $nombre]);
        }

        foreach (['perro' => ['Mestizo', 'Labrador'], 'gato' => ['Europeo común', 'Siamés']] as $codigo => $razas) {
            $id = DB::table('especies')->where('codigo', $codigo)->value('id');
            foreach ($razas as $nombre) {
                DB::table('razas')->updateOrInsert(['usuario_id' => null, 'especie_id' => $id, 'nombre' => $nombre], []);
            }
        }
    }
}
