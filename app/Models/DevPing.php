<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Table;
use Illuminate\Database\Eloquent\Model;

/**
 * @property string $id
 * @property int $version
 */
#[Table('dev_ping', keyType: 'string', incrementing: false, timestamps: false)]
class DevPing extends Model {}
